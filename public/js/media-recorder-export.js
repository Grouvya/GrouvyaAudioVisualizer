export function getWebMMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null;
  return ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((type) => MediaRecorder.isTypeSupported(type)) || null;
}

export async function recordWebM({ audioBuffer, canvas, drawFrame, clipStart, clipDuration, fps, bitrateMbps, onProgress, signal }) {
  const mimeType = getWebMMimeType();
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!mimeType || !AudioContextClass || typeof canvas.captureStream !== 'function') {
    throw new Error('Neither MP4 nor WebM recording is supported in this browser.');
  }
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');

  const audioContext = new AudioContextClass();
  let stream;
  let destination;
  let silence;
  let silenceStarted = false;
  let source;
  let recorder;
  let animationId;
  let startupTimer;
  let abortHandler;
  try {
    await audioContext.resume();
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    destination = audioContext.createMediaStreamDestination();
    silence = audioContext.createConstantSource();
    silence.offset.value = 0;
    silence.connect(destination);
    silence.start();
    silenceStarted = true;
    source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(destination);
    drawFrame(0);
    stream = canvas.captureStream(fps);
    for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: Math.max(4, bitrateMbps) * 1_000_000,
      audioBitsPerSecond: 192_000,
    });

    return await new Promise((resolve, reject) => {
      const chunks = [];
      let settled = false;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = (event) => fail(event.error || new Error('WebM recording failed.'));
      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        if (!chunks.length) reject(new Error('WebM recording produced no data.'));
        else resolve(new Blob(chunks, { type: 'video/webm' }));
      };
      source.onended = () => {
        if (recorder.state !== 'inactive') recorder.stop();
      };
      abortHandler = () => fail(new DOMException('Export cancelled', 'AbortError'));
      signal?.addEventListener('abort', abortHandler, { once: true });
      if (signal?.aborted) {
        abortHandler();
        return;
      }
      recorder.onstart = () => {
        try {
          if (settled) return;
          clearTimeout(startupTimer);
          if (animationId != null) cancelAnimationFrame(animationId);
          const startTime = audioContext.currentTime;
          source.start(0, clipStart, clipDuration);
          const tick = () => {
            if (settled) return;
            try {
              const elapsed = Math.min(clipDuration, Math.max(0, audioContext.currentTime - startTime));
              drawFrame(elapsed);
              onProgress?.({ phase: 'video', percent: elapsed / clipDuration * 100, etaSec: clipDuration - elapsed });
              animationId = requestAnimationFrame(tick);
            } catch (error) {
              fail(error);
            }
          };
          animationId = requestAnimationFrame(tick);
        } catch (error) {
          fail(error);
        }
      };
      recorder.start();
      startupTimer = setTimeout(() => fail(new Error('WebM recorder failed to start.')), 15000);
      const warmup = () => {
        if (settled) return;
        try {
          drawFrame(0);
          animationId = requestAnimationFrame(warmup);
        } catch (error) {
          fail(error);
        }
      };
      warmup();
    });
  } finally {
    if (abortHandler) signal?.removeEventListener('abort', abortHandler);
    clearTimeout(startupTimer);
    if (animationId != null) cancelAnimationFrame(animationId);
    if (source) {
      source.onended = null;
      try { source.stop(); } catch (error) {
        if (error.name !== 'InvalidStateError') console.error('Could not stop export audio:', error);
      }
      source.disconnect();
    }
    if (silence) {
      if (silenceStarted) silence.stop();
      silence.disconnect();
    }
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream?.getTracks().forEach((track) => track.stop());
    if (!stream) destination?.stream.getTracks().forEach((track) => track.stop());
    await audioContext.close();
  }
}
