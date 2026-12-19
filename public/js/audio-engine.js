/**
 * Audio Engine: ID3v2 metadata parser, Radix-2 Cooley-Tukey FFT,
 * and audio-reactive band/beat feature extractor.
 */

export function parseID3v2(arrayBuffer) {
  const result = { title: '', artist: '', albumArtUrl: null, albumArtBlob: null };
  const bytes = new Uint8Array(arrayBuffer);
  if (bytes.length < 10) return result;

  // Check "ID3" header
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return result;
  }

  const version = bytes[3];
  const flags = bytes[5];
  const tagSize =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f);

  let offset = 10;
  // Skip extended header if present
  if ((flags & 0x40) !== 0 && offset + 4 <= bytes.length) {
    const extSize =
      version === 4
        ? ((bytes[offset] & 0x7f) << 21) |
          ((bytes[offset + 1] & 0x7f) << 14) |
          ((bytes[offset + 2] & 0x7f) << 7) |
          (bytes[offset + 3] & 0x7f)
        : (bytes[offset] << 24) |
          (bytes[offset + 1] << 16) |
          (bytes[offset + 2] << 8) |
          bytes[offset + 3];
    offset += version === 4 ? extSize : extSize + 4;
  }

  const end = Math.min(bytes.length, 10 + tagSize);

  while (offset + 10 <= end) {
    const frameId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    if (frameId === '\0\0\0\0' || !/^[A-Z0-9]{4}$/.test(frameId)) break;

    const frameSize =
      version === 4
        ? ((bytes[offset + 4] & 0x7f) << 21) |
          ((bytes[offset + 5] & 0x7f) << 14) |
          ((bytes[offset + 6] & 0x7f) << 7) |
          (bytes[offset + 7] & 0x7f)
        : (bytes[offset + 4] << 24) |
          (bytes[offset + 5] << 16) |
          (bytes[offset + 6] << 8) |
          bytes[offset + 7];

    offset += 10;
    if (frameSize <= 0 || offset + frameSize > end) break;

    const frameData = bytes.subarray(offset, offset + frameSize);

    if (frameId === 'TIT2' && !result.title) {
      result.title = decodeTextFrame(frameData).trim();
    } else if (frameId === 'TPE1' && !result.artist) {
      result.artist = decodeTextFrame(frameData).trim();
    } else if (frameId === 'APIC' && !result.albumArtUrl) {
      const pic = decodeAPICFrame(frameData);
      if (pic) {
        result.albumArtBlob = pic;
        result.albumArtUrl = URL.createObjectURL(pic);
      }
    }

    offset += frameSize;
  }

  return result;
}

function decodeTextFrame(data) {
  if (data.length < 2) return '';
  const encoding = data[0];
  const payload = data.subarray(1);
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(payload).replace(/\0/g, '');
    } else if (encoding === 1) {
      return new TextDecoder('utf-16').decode(payload).replace(/\0/g, '');
    } else if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(payload).replace(/\0/g, '');
    } else {
      return new TextDecoder('utf-8').decode(payload).replace(/\0/g, '');
    }
  } catch {
    return '';
  }
}

function decodeAPICFrame(data) {
  if (data.length < 4) return null;
  const encoding = data[0];
  let idx = 1;

  // Read MIME type (null-terminated ASCII)
  let mime = '';
  while (idx < data.length && data[idx] !== 0) {
    mime += String.fromCharCode(data[idx]);
    idx++;
  }
  idx++; // skip null terminator
  if (idx >= data.length) return null;

  idx++; // skip picture type byte

  // Skip description (null-terminated according to encoding)
  if (encoding === 1 || encoding === 2) {
    while (idx + 1 < data.length && !(data[idx] === 0 && data[idx + 1] === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < data.length && data[idx] !== 0) {
      idx++;
    }
    idx++;
  }

  if (idx >= data.length) return null;
  const imgBytes = data.subarray(idx);
  if (imgBytes.length < 16) return null;

  const safeMime = mime && mime.includes('/') ? mime : 'image/jpeg';
  return new Blob([imgBytes], { type: safeMime });
}

/**
 * Fast precomputed Radix-2 FFT for deterministic offline frame analysis.
 */
export class FastFFT {
  constructor(size = 2048) {
    this.size = size;
    this.half = size >> 1;
    this.real = new Float32Array(size);
    this.imag = new Float32Array(size);
    this.window = new Float32Array(size);
    this.bitRev = new Uint32Array(size);
    this.cosTable = new Float32Array(this.half);
    this.sinTable = new Float32Array(this.half);

    const bits = Math.log2(size);
    for (let i = 0; i < size; i++) {
      // Hann window
      this.window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
      let rev = 0;
      for (let b = 0; b < bits; b++) {
        if ((i >> b) & 1) rev |= 1 << (bits - 1 - b);
      }
      this.bitRev[i] = rev;
    }

    for (let i = 0; i < this.half; i++) {
      const angle = (-2 * Math.PI * i) / size;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }
  }

  /**
   * Computes 0..255 byte spectrum (matching Web Audio AnalyserNode)
   * from mono time-domain samples centered at sampleIndex.
   */
  computeByteSpectrum(monoSamples, sampleIndex, outBytes) {
    const n = this.size;
    const half = this.half;
    const start = Math.floor(sampleIndex - half);

    for (let i = 0; i < n; i++) {
      const srcIdx = start + i;
      const sample = srcIdx >= 0 && srcIdx < monoSamples.length ? monoSamples[srcIdx] : 0;
      const revIdx = this.bitRev[i];
      this.real[revIdx] = sample * this.window[i];
      this.imag[revIdx] = 0;
    }

    for (let len = 2; len <= n; len <<= 1) {
      const halfLen = len >> 1;
      const step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let j = 0; j < halfLen; j++) {
          const tIdx = j * step;
          const cos = this.cosTable[tIdx];
          const sin = this.sinTable[tIdx];
          const rEven = this.real[i + j];
          const iEven = this.imag[i + j];
          const rOdd = this.real[i + j + halfLen];
          const iOdd = this.imag[i + j + halfLen];

          const tReal = cos * rOdd - sin * iOdd;
          const tImag = sin * rOdd + cos * iOdd;

          this.real[i + j] = rEven + tReal;
          this.imag[i + j] = iEven + tImag;
          this.real[i + j + halfLen] = rEven - tReal;
          this.imag[i + j + halfLen] = iEven - tImag;
        }
      }
    }

    const minDb = -92;
    const maxDb = -16;
    const rangeDb = maxDb - minDb;
    const invN = 2 / n;

    for (let i = 0; i < half; i++) {
      const re = this.real[i];
      const im = this.imag[i];
      const mag = Math.sqrt(re * re + im * im) * invN;
      const db = mag > 1e-8 ? 20 * Math.log10(mag) : minDb;
      const norm = Math.max(0, Math.min(1, (db - minDb) / rangeDb));
      outBytes[i] = (norm * 255) | 0;
    }
  }
}

/**
 * Extracts normalized audio features (0..1) and 64 log-spaced spectrum bands.
 */
export function createAudioFeatureState() {
  return {
    subBass: 0,
    bass: 0,
    lowMid: 0,
    mid: 0,
    high: 0,
    energy: 0,
    beat: 0,
    prevBass: 0,
    avgBass: 0.2,
    peakGain: 1.0,
    beatCooldown: 0,
    bands: new Float32Array(64),
    waveform: new Float32Array(128),
  };
}

export function updateAudioFeatures(freqBytes, timeBytes, sampleRate, state, dt = 1 / 60, sensitivity = 1.5) {
  const binCount = freqBytes.length;
  const nyquist = sampleRate * 0.5;
  const hzPerBin = nyquist / binCount;

  // Peak-weighted band energy so wide high-frequency bands stay responsive
  const bandEnergy = (minHz, maxHz) => {
    const start = Math.max(0, Math.floor(minHz / hzPerBin));
    const end = Math.min(binCount - 1, Math.ceil(maxHz / hzPerBin));
    if (end < start) return 0;
    let sum = 0;
    let maxVal = 0;
    for (let i = start; i <= end; i++) {
      const v = freqBytes[i];
      sum += v;
      if (v > maxVal) maxVal = v;
    }
    const avg = sum / ((end - start + 1) * 255);
    const peak = maxVal / 255;
    return avg * 0.55 + peak * 0.45;
  };

  const rawSub = bandEnergy(20, 65);
  const rawBass = bandEnergy(65, 250);
  const rawLowMid = bandEnergy(250, 550);
  const rawMid = bandEnergy(550, 2200);
  const rawHigh = bandEnergy(2200, 12000);

  // Adaptive peak gain so quiet and loud tracks both drive full 0..1 range
  const framePeak = Math.max(rawSub, rawBass, rawMid, rawHigh);
  if (framePeak > 0.02) {
    const targetGain = Math.min(2.6, Math.max(0.85, 0.78 / framePeak));
    state.peakGain = state.peakGain * 0.96 + targetGain * 0.04;
  }
  const g = state.peakGain * sensitivity;

  const shape = (v) => Math.min(1.35, Math.pow(Math.max(0, v * g), 0.9));

  const smooth = (curr, target, attack = 0.72, release = 0.24) => {
    const k = target > curr ? attack : release;
    return curr + (target - curr) * Math.min(1, k * (dt * 60));
  };

  state.subBass = smooth(state.subBass, shape(rawSub), 0.78, 0.24);
  state.bass = smooth(state.bass, shape(rawBass), 0.82, 0.24);
  state.lowMid = smooth(state.lowMid, shape(rawLowMid), 0.72, 0.24);
  state.mid = smooth(state.mid, shape(rawMid), 0.72, 0.26);
  state.high = smooth(state.high, shape(rawHigh), 0.78, 0.28);
  state.energy = Math.min(
    1.35,
    state.subBass * 0.25 + state.bass * 0.38 + state.mid * 0.22 + state.high * 0.15
  );

  // Adaptive beat / kick-drum onset detection
  state.beatCooldown = Math.max(0, state.beatCooldown - dt);
  state.avgBass = state.avgBass * 0.94 + rawBass * 0.06;
  const bassDelta = rawBass - state.prevBass;
  if (
    (rawBass > state.avgBass * 1.16 || bassDelta > 0.045) &&
    rawBass > 0.14 &&
    state.beatCooldown <= 0
  ) {
    state.beat = 1.0;
    state.beatCooldown = 0.12;
  } else {
    state.beat = Math.max(0, state.beat - dt * 5.2);
  }
  state.prevBass = state.prevBass * 0.55 + rawBass * 0.45;

  // 64 logarithmically spaced bands (25Hz .. 14000Hz)
  const minLog = Math.log10(25);
  const maxLog = Math.log10(Math.min(14000, nyquist * 0.9));
  for (let b = 0; b < 64; b++) {
    const f0 = Math.pow(10, minLog + ((maxLog - minLog) * b) / 64);
    const f1 = Math.pow(10, minLog + ((maxLog - minLog) * (b + 1)) / 64);
    const val = shape(bandEnergy(f0, f1));
    state.bands[b] = smooth(state.bands[b], val, 0.82, 0.28);
  }

  // 128 waveform points (-1..1)
  if (timeBytes && timeBytes.length > 0) {
    const step = timeBytes.length / 128;
    for (let i = 0; i < 128; i++) {
      const idx = Math.floor(i * step);
      state.waveform[i] = ((timeBytes[idx] - 128) / 128) * Math.min(1.8, sensitivity);
    }
  }
}

export function mixToMono(audioBuffer) {
  const len = audioBuffer.length;
  const channels = audioBuffer.numberOfChannels;
  const mono = new Float32Array(len);
  for (let c = 0; c < channels; c++) {
    const ch = audioBuffer.getChannelData(c);
    for (let i = 0; i < len; i++) {
      mono[i] += ch[i];
    }
  }
  if (channels > 1) {
    const inv = 1 / channels;
    for (let i = 0; i < len; i++) mono[i] *= inv;
  }
  return mono;
}
