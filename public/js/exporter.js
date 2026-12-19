/**
 * Full HD (1920x1080) Video Exporter
 * Primary: Fast offline WebCodecs (H.264 + AAC) -> MP4 via mp4-muxer
 * Fallback: Real-time MediaRecorder (VP9/Opus) -> WebM
 */
import { Muxer, ArrayBufferTarget } from '/vendor/mp4-muxer.mjs';
import {
  FastFFT,
  createAudioFeatureState,
  updateAudioFeatures,
  mixToMono,
} from './audio-engine.js';
import { generateRandomConfig } from './randomizer.js';
import { renderVisualizerFrame } from './visualizers.js';
import { recordWebM } from './media-recorder-export.js';

export async function isWebCodecsSupported(width = 1920, height = 1080, fps = 30, bitrateMbps = 14) {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') {
    return false;
  }
  try {
    const vSupport = await pickVideoConfig(width, height, fps, bitrateMbps);
    const aSupport = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: 48000,
      numberOfChannels: 2,
      bitrate: 192_000,
    });
    return Boolean(vSupport && aSupport.supported);
  } catch {
    return false;
  }
}

async function pickVideoConfig(width, height, fps, bitrateMbps = 14) {
  const is4k = width >= 3000 || height >= 3000;
  const codecs = is4k
    ? ['avc1.640033', 'avc1.640032', 'avc1.4D0033', 'avc1.42E033']
    : ['avc1.64002A', 'avc1.640028', 'avc1.4D002A', 'avc1.42E028'];
  const bitrate = Math.max(4, bitrateMbps) * 1_000_000;

  for (const codec of codecs) {
    const cfg = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      hardwareAcceleration: 'prefer-hardware',
    };
    const res = await VideoEncoder.isConfigSupported(cfg);
    if (res.supported) return res.config;
  }
  return null;
}

async function resampleClipTo48kStereo(audioBuffer, startSec, endSec) {
  const targetRate = 48000;
  const clipDur = Math.max(0.1, endSec - startSec);
  const totalSamples = Math.ceil(clipDur * targetRate);
  const offline = new OfflineAudioContext(2, totalSamples, targetRate);
  const src = offline.createBufferSource();
  src.buffer = audioBuffer;
  src.connect(offline.destination);
  src.start(0, startSec, clipDur);
  return await offline.startRendering();
}

function getClipBounds(audioBuffer, startSec, endSec) {
  const start = Math.max(0, Math.min(startSec, Math.max(0, audioBuffer.duration - 0.2)));
  const end = endSec != null && endSec > start ? Math.min(audioBuffer.duration, endSec) : audioBuffer.duration;
  return { start, duration: end - start };
}

function createExportRenderer({ audioBuffer, config, metadata, albumArtImg, width, height, fps, sensitivity, fx, bgMedia, fadeSec, evolveMode, locks, clipStart, clipDuration, canvas }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const mono = mixToMono(audioBuffer);
  const fft = new FastFFT(2048);
  const freqBytes = new Uint8Array(1024);
  const timeBytes = new Uint8Array(128);
  const featureState = createAudioFeatureState();
  let activeConfig = config;
  let lastEvolveTime = 0;
  let lastTime = 0;

  return (tRel) => {
    const tAbs = clipStart + tRel;
    const sampleIdx = Math.floor(tAbs * audioBuffer.sampleRate);
    fft.computeByteSpectrum(mono, sampleIdx, freqBytes);
    for (let i = 0; i < 128; i++) {
      const si = sampleIdx - 64 + i * 8;
      const val = si >= 0 && si < mono.length ? mono[si] : 0;
      timeBytes[i] = Math.max(0, Math.min(255, Math.round((val + 1) * 127.5)));
    }
    updateAudioFeatures(freqBytes, timeBytes, audioBuffer.sampleRate, featureState, Math.max(1 / fps, tRel - lastTime), sensitivity);
    lastTime = tRel;

    if (evolveMode !== 'off') {
      const interval = evolveMode === '8s' ? 8 : evolveMode === '16s' ? 16 : 6;
      const shouldEvolve = evolveMode === 'drop'
        ? featureState.beat > 0.88 && tRel - lastEvolveTime >= interval
        : tRel - lastEvolveTime >= interval;
      if (shouldEvolve && tRel > 0.5) {
        lastEvolveTime = tRel;
        activeConfig = generateRandomConfig({
          forceEngine: locks.engine ? activeConfig.engineId : undefined,
          forceLayout: locks.layout ? activeConfig.overlayLayout : undefined,
          forcePalette: locks.palette ? activeConfig.palette : undefined,
        });
      }
    }

    let fadeAlpha = 1;
    if (fadeSec > 0) {
      if (tRel < fadeSec) fadeAlpha = tRel / fadeSec;
      else if (tRel > clipDuration - fadeSec) fadeAlpha = Math.max(0, (clipDuration - tRel) / fadeSec);
    }
    renderVisualizerFrame({
      ctx, width, height, time: tAbs, duration: audioBuffer.duration,
      audio: featureState, config: activeConfig, metadata, albumArtImg, fx, bgMedia, fadeAlpha,
    });
  };
}

export async function exportWebMVideo(options) {
  const { start, duration } = getClipBounds(options.audioBuffer, options.startSec || 0, options.endSec);
  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const drawFrame = createExportRenderer({ ...options, canvas, clipStart: start, clipDuration: duration });
  return recordWebM({ ...options, canvas, drawFrame, clipStart: start, clipDuration: duration });
}

export async function exportFullHDVideo({
  audioBuffer,
  config,
  metadata,
  albumArtImg,
  width = 1920,
  height = 1080,
  fps = 30,
  bitrateMbps = 14,
  sensitivity = 1.5,
  fx = {},
  bgMedia = null,
  fadeSec = 0,
  evolveMode = 'off',
  locks = {},
  startSec = 0,
  endSec = null,
  onProgress,
  signal,
}) {
  const { start: clipStart, duration: clipDuration } = getClipBounds(audioBuffer, startSec, endSec);
  const clipEnd = clipStart + clipDuration;

  const videoConfig = await pickVideoConfig(width, height, fps, bitrateMbps);
  if (!videoConfig) {
    throw new Error(`H.264 WebCodecs VideoEncoder is not supported for ${width}x${height}.`);
  }

  onProgress?.({ phase: 'audio', percent: 2 });

  const stereo48k = await resampleClipTo48kStereo(audioBuffer, clipStart, clipEnd);
  const totalFrames = Math.max(1, Math.ceil(clipDuration * fps));

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    audio: {
      codec: 'aac',
      numberOfChannels: 2,
      sampleRate: 48000,
    },
    fastStart: 'in-memory',
  });

  let encodeError = null;

  let videoEncoder;
  let audioEncoder;
  try {
    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encodeError = err;
      },
    });
    videoEncoder.configure(videoConfig);

    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err;
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      sampleRate: 48000,
      numberOfChannels: 2,
      bitrate: 192_000,
    });

    // 1. Encode Audio
    const chL = stereo48k.getChannelData(0);
    const chR = stereo48k.getChannelData(1);
    const chunkFrames = 1024;
    const planar = new Float32Array(chunkFrames * 2);

    for (let offset = 0; offset < stereo48k.length; offset += chunkFrames) {
      if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
      if (encodeError) throw encodeError;

      const count = Math.min(chunkFrames, stereo48k.length - offset);
      const buf = new Float32Array(count * 2);
      buf.set(chL.subarray(offset, offset + count), 0);
      buf.set(chR.subarray(offset, offset + count), count);

      const timestamp = Math.round((offset / 48000) * 1_000_000);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: 48000,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp,
        data: buf,
      });
      audioEncoder.encode(audioData);
      audioData.close();

      if (audioEncoder.encodeQueueSize > 24) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    await audioEncoder.flush();
    if (encodeError) throw encodeError;
    audioEncoder.close();

    // 2. Render & Encode 1920x1080 Video Frames
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const drawFrame = createExportRenderer({
      audioBuffer, config, metadata, albumArtImg, width, height, fps, sensitivity,
      fx, bgMedia, fadeSec, evolveMode, locks, clipStart, clipDuration, canvas,
    });
    const startTimeMs = performance.now();

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal?.aborted) {
        throw new DOMException('Export cancelled', 'AbortError');
      }
      if (encodeError) throw encodeError;

      const tRel = frameIdx / fps;
      drawFrame(tRel);

      const timestampUs = Math.round(tRel * 1_000_000);
      const frame = new VideoFrame(canvas, { timestamp: timestampUs });
      videoEncoder.encode(frame, { keyFrame: frameIdx % (fps * 2) === 0 });
      frame.close();

      while (videoEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 2));
      }

      if (frameIdx % 4 === 0 || frameIdx === totalFrames - 1) {
        const elapsedSec = (performance.now() - startTimeMs) / 1000;
        const progress = (frameIdx + 1) / totalFrames;
        const etaSec = progress > 0.02 ? (elapsedSec / progress) * (1 - progress) : 0;
        onProgress?.({
          phase: 'video',
          frame: frameIdx + 1,
          totalFrames,
          percent: 5 + progress * 93,
          etaSec,
        });
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    onProgress?.({ phase: 'muxing', percent: 99 });
    await videoEncoder.flush();
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    if (encodeError) throw encodeError;
    videoEncoder.close();
    muxer.finalize();

    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
  }
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
