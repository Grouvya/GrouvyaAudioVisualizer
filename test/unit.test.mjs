import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FastFFT, parseID3v2, createAudioFeatureState, updateAudioFeatures } from '../public/js/audio-engine.js';
import { mulberry32, generateRandomConfig } from '../public/js/randomizer.js';
import { parseLRC, getActiveLyric } from '../public/js/lyrics-and-color.js';
import { getSocialPlatform, drawSocialIcon } from '../public/js/social-icons.js';
import { layoutSocialAccounts } from '../public/js/social-layout.js';
import { I18N } from '../public/js/i18n.js';
import { getWebMMimeType, recordWebM } from '../public/js/media-recorder-export.js';

test('FastFFT detects 1000 Hz sine wave peak in the expected bin', () => {
  const sr = 48000;
  const fftSize = 2048;
  const freq = 1000;
  const samples = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    samples[i] = Math.sin((2 * Math.PI * freq * i) / sr);
  }

  const fft = new FastFFT(fftSize);
  const outBytes = new Uint8Array(fftSize >> 1);
  fft.computeByteSpectrum(samples, fftSize >> 1, outBytes);

  let maxBin = 0;
  for (let i = 1; i < outBytes.length; i++) {
    if (outBytes[i] > outBytes[maxBin]) maxBin = i;
  }
  const expectedBin = Math.round((freq * fftSize) / sr);
  assert.ok(Math.abs(maxBin - expectedBin) <= 1, `Expected bin ~${expectedBin}, got ${maxBin}`);
  assert.ok(outBytes[maxBin] > 200, `Expected strong peak > 200, got ${outBytes[maxBin]}`);
});

test('parseID3v2 extracts TIT2 and TPE1 from a minimal ID3v2.3 tag', () => {
  const titleBytes = Buffer.from('\x00Midnight Horizon', 'latin1');
  const artistBytes = Buffer.from('\x00Grouvya!', 'latin1');

  const makeFrame = (id, payload) => {
    const hdr = Buffer.alloc(10);
    hdr.write(id, 0, 4, 'ascii');
    hdr.writeUInt32BE(payload.length, 4);
    return Buffer.concat([hdr, payload]);
  };

  const frames = Buffer.concat([makeFrame('TIT2', titleBytes), makeFrame('TPE1', artistBytes)]);
  const tagHdr = Buffer.from([
    0x49, 0x44, 0x33, // "ID3"
    3, 0, 0,          // v2.3, no flags
    0, 0, 0, frames.length,
  ]);
  const full = Buffer.concat([tagHdr, frames]);
  const parsed = parseID3v2(full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength));
  assert.equal(parsed.title, 'Midnight Horizon');
  assert.equal(parsed.artist, 'Grouvya!');
});

test('parseLRC and getActiveLyric parse timestamps and return active line', () => {
  const lrc = `[00:01.50] First line\n[00:05.00] Second line\n[00:10.25] Third line`;
  const entries = parseLRC(lrc);
  assert.equal(entries.length, 3);
  assert.equal(getActiveLyric(entries, 0.5), null);
  assert.equal(getActiveLyric(entries, 2.0).text, 'First line');
  assert.equal(getActiveLyric(entries, 7.5).text, 'Second line');
  assert.equal(getActiveLyric(entries, 12.0).text, 'Third line');
});

test('generateRandomConfig is deterministic per seed and respects locks', () => {
  const a = generateRandomConfig({ seed: 123456 });
  const b = generateRandomConfig({ seed: 123456 });
  assert.equal(a.engineId, b.engineId);
  assert.equal(a.overlayLayout, b.overlayLayout);
  assert.equal(a.seedHex, b.seedHex);

  const locked = generateRandomConfig({ seed: 999, forceEngine: 'aurora', forceLayout: 'cinema-bar' });
  assert.equal(locked.engineId, 'aurora');
  assert.equal(locked.overlayLayout, 'cinema-bar');

  const rng = mulberry32(42);
  const v1 = rng();
  assert.ok(v1 >= 0 && v1 < 1);
});

test('updateAudioFeatures produces non-zero bass and beat on strong low-freq input', () => {
  const state = createAudioFeatureState();
  const freqBytes = new Uint8Array(1024);
  const timeBytes = new Uint8Array(128).fill(128);
  // Put strong energy in low-frequency bins (65..200 Hz at 48kHz -> bins ~3..9)
  for (let i = 3; i <= 9; i++) freqBytes[i] = 240;
  updateAudioFeatures(freqBytes, timeBytes, 48000, state, 1 / 60, 1.5);
  assert.ok(state.bass > 0.3, `Expected bass > 0.3, got ${state.bass}`);
  assert.equal(state.beat, 1.0);
});

test('social icons use platform paths and safely fall back for unknown platforms', () => {
  for (const platform of ['tiktok', 'youtube', 'spotify', 'instagram', 'soundcloud', 'apple', 'x', 'twitch']) {
    const icon = getSocialPlatform(platform);
    assert.ok(icon.name && icon.path.startsWith('M'), `Missing icon for ${platform}`);
    assert.notEqual(icon, getSocialPlatform('link'));
  }
  assert.equal(getSocialPlatform('unknown'), getSocialPlatform('link'));
  assert.equal(getSocialPlatform('__proto__'), getSocialPlatform('link'));
});

test('social icon drawing caches the vector and restores the canvas state', () => {
  const originalPath = globalThis.Path2D;
  const paths = [];
  globalThis.Path2D = class {
    constructor(path) { paths.push(path); }
  };
  const calls = [];
  const ctx = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    beginPath() {},
    arc() {},
    translate() {},
    scale() {},
    fill: (path) => { if (path) calls.push(path); },
  };
  try {
    drawSocialIcon(ctx, 'youtube', 10, 10, 8);
    drawSocialIcon(ctx, 'youtube', 10, 10, 8);
    assert.deepEqual(paths, [getSocialPlatform('youtube').path]);
    assert.equal(calls.filter((call) => call === 'save').length, 2);
    assert.equal(calls.filter((call) => call === 'restore').length, 2);
    assert.equal(calls.filter((call) => call instanceof globalThis.Path2D).length, 2);
  } finally {
    if (originalPath === undefined) delete globalThis.Path2D;
    else globalThis.Path2D = originalPath;
  }
});

test('social overlays stay within landscape and portrait frames and indicate hidden accounts', () => {
  const accounts = Array.from({ length: 60 }, (_, i) => ({ platform: 'youtube', handle: `@${'long'.repeat(100)}${i}` }));
  const measure = (text) => Array.from(text).length * 12;
  for (const [width, height] of [[1920, 1080], [1080, 1920], [320, 180]]) {
    for (const position of ['top-left', 'top-right', 'bottom-right']) {
      const items = layoutSocialAccounts(accounts, width, height, position, measure);
      assert.ok(items.length > 0 && items.length < accounts.length);
      assert.equal(items.at(-1).label, `+${accounts.length - items.length + 1}`);
      for (const item of items) {
        assert.ok(item.x >= 0 && item.y >= 0);
        assert.ok(item.x + item.width <= width && item.y + item.height <= height);
        if (item.platform) assert.ok(item.label.endsWith('…'));
      }
      for (let i = 1; i < items.length; i++) {
        assert.ok(Math.abs(items[i].y - items[i - 1].y) >= items[i].height);
      }
    }
  }
});

test('Georgian and English cover every marked interface translation', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-placeholder|-title|-alt)?="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(Object.keys(I18N.ka).sort(), Object.keys(I18N.en).sort());
  for (const key of keys) {
    assert.ok(I18N.en[key], `Missing English translation: ${key}`);
    assert.ok(I18N.ka[key], `Missing Georgian translation: ${key}`);
  }
});

test('application and MSIX versions stay in sync', () => {
  const manifest = readFileSync(new URL('../AppxManifest.xml', import.meta.url), 'utf8');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const version = manifest.match(/<Identity\b[\s\S]*?\bVersion="([^"]+)"/)?.[1];
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.equal(version, `${pkg.version}.0`);
});

test('WebM recording selects a supported codec and cleans up audio and video tracks', async () => {
  const old = {
    MediaRecorder: globalThis.MediaRecorder,
    AudioContext: globalThis.AudioContext,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
  const stopped = [];
  let audioStart;
  let closed = false;
  const audioTrack = { stop: () => stopped.push('audio') };
  const videoTrack = { stop: () => stopped.push('video') };
  globalThis.MediaRecorder = class {
    static isTypeSupported(type) { return type === 'video/webm;codecs=vp8,opus'; }
    constructor(stream, options) { this.state = 'inactive'; this.options = options; }
    start() { this.state = 'recording'; setImmediate(() => this.onstart()); }
    stop() {
      this.state = 'inactive';
      this.ondataavailable({ data: new Blob(['video']) });
      this.onstop();
    }
  };
  globalThis.AudioContext = class {
    currentTime = 0;
    async resume() {}
    async close() { closed = true; }
    createMediaStreamDestination() { return { stream: { getAudioTracks: () => [audioTrack] } }; }
    createConstantSource() { return { offset: {}, connect() {}, disconnect() {}, start() {}, stop() {} }; }
    createBufferSource() {
      return {
        connect() {}, disconnect() {}, stop() {},
        start(when, offset, duration) {
          audioStart = { when, offset, duration };
          setImmediate(() => this.onended?.());
        },
      };
    }
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  const tracks = [videoTrack];
  const canvas = { captureStream: () => ({ addTrack: (track) => tracks.push(track), getTracks: () => tracks }) };
  try {
    assert.equal(getWebMMimeType(), 'video/webm;codecs=vp8,opus');
    let drawn = 0;
    const blob = await recordWebM({
      audioBuffer: {}, canvas, drawFrame: () => drawn++, clipStart: 2, clipDuration: 1,
      fps: 30, bitrateMbps: 10,
    });
    assert.equal(blob.type, 'video/webm');
    assert.deepEqual(audioStart, { when: 0, offset: 2, duration: 1 });
    assert.equal(drawn, 2);
    assert.deepEqual(stopped.sort(), ['audio', 'video']);
    assert.equal(closed, true);
  } finally {
    for (const [name, value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  }
});

test('WebM recording rejects a pre-cancelled export', async () => {
  const old = globalThis.MediaRecorder;
  globalThis.MediaRecorder = class { static isTypeSupported() { return true; } };
  const oldAudio = globalThis.AudioContext;
  globalThis.AudioContext = class {};
  try {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(recordWebM({ canvas: { captureStream() {} }, signal: controller.signal }), { name: 'AbortError' });
  } finally {
    if (old === undefined) delete globalThis.MediaRecorder; else globalThis.MediaRecorder = old;
    if (oldAudio === undefined) delete globalThis.AudioContext; else globalThis.AudioContext = oldAudio;
  }
});
