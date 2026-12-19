/**
 * Full HD (1920x1080) Abstract Audio Visualizer Renderer
 * 8 deterministic generative engines + 5 randomized metadata/album-art layouts.
 */
import { mulberry32 } from './randomizer.js';
import { sharedShaderRenderer } from './webgl-shaders.js';
import { getActiveLyric } from './lyrics-and-color.js';
import { drawSocialIcon } from './social-icons.js';
import { layoutSocialAccounts } from './social-layout.js';

// Cache seeded geometry per seed so frame rendering stays allocation-light
let cachedSeed = null;
let cachedData = null;

function getSeededData(seed, particleCount) {
  if (cachedSeed === seed && cachedData) return cachedData;
  const rng = mulberry32(seed ^ 0x9e3779b9);

  const stars = Array.from({ length: 240 }, () => ({
    x: rng(),
    y: rng(),
    z: 0.2 + rng() * 0.8,
    size: 0.8 + rng() * 2.4,
    phase: rng() * Math.PI * 2,
  }));

  const particles = Array.from({ length: particleCount }, (_, i) => ({
    angle: rng() * Math.PI * 2,
    radius: 0.08 + rng() * 0.45,
    speed: 0.3 + rng() * 1.4,
    size: 2 + rng() * 6,
    band: i % 64,
    phase: rng() * Math.PI * 2,
    orbitTilt: (rng() - 0.5) * 0.8,
  }));

  const blobs = Array.from({ length: 7 }, (_, i) => ({
    cx: 0.15 + rng() * 0.7,
    cy: 0.15 + rng() * 0.7,
    r: 0.22 + rng() * 0.28,
    vx: (rng() - 0.5) * 0.25,
    vy: (rng() - 0.5) * 0.25,
    phase: rng() * Math.PI * 2,
    colorIdx: i % 3,
  }));

  cachedSeed = seed;
  cachedData = { stars, particles, blobs };
  return cachedData;
}

export function renderVisualizerFrame({
  ctx,
  width,
  height,
  time,
  duration,
  audio,
  config,
  metadata,
  albumArtImg,
  fx = {},
  bgMedia = null,
  fadeAlpha = 1,
}) {
  const { palette, engineId, speed, intensity } = config;
  const glowMult = fx.glowMult ?? 1.0;
  const trailAlpha = Math.max(0, Math.min(0.85, fx.trailAlpha ?? 0));
  const grainAmount = Math.max(0, Math.min(1, fx.grain ?? 0));
  const effectiveGlow = config.glowStrength * glowMult;
  const t = time * speed;
  const cx = width * (0.5 + config.centerOffsetX);
  const cy = height * (0.5 + config.centerOffsetY);
  const seeded = getSeededData(config.seed, config.particleCount);

  // 1. Deep gradient backdrop (with optional motion-blur trails)
  ctx.globalCompositeOperation = 'source-over';
  if (trailAlpha > 0.02 && !engineId.startsWith('shader-') && !bgMedia?.el) {
    ctx.globalAlpha = 1 - trailAlpha;
  }
  const bgGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(width, height) * 0.75);
  bgGrad.addColorStop(0, palette.bgMid);
  bgGrad.addColorStop(1, palette.bgDeep);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;

  // 1b. Optional Custom Background Photo / Video Loop with Blur, Dim & Beat-Zoom
  if (bgMedia?.el) {
    drawCustomBackground(ctx, width, height, bgMedia, audio);
  }

  // 2. Subtle ambient nebula clouds behind 2D engines
  if (!engineId.startsWith('shader-')) {
    drawAmbientClouds(ctx, width, height, t, audio, config, seeded.blobs);
  }

  // 3. Dispatch abstract engine with audio-reactive camera zoom pulse
  const camScale = 1 + audio.beat * 0.045 * intensity + audio.bass * 0.03 * intensity;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(camScale, camScale);
  ctx.translate(-cx, -cy);
  const effectiveConfig = { ...config, glowStrength: effectiveGlow };
  switch (engineId) {
    case 'shader-fractal':
    case 'shader-vortex':
    case 'shader-3d-terrain':
    case 'shader-3d-monolith':
    case 'shader-custom': {
      const shaderCanvas = sharedShaderRenderer.render(engineId, width, height, t, audio, palette);
      if (shaderCanvas) {
        if (bgMedia?.el) {
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.86;
        }
        ctx.drawImage(shaderCanvas, 0, 0, width, height);
        ctx.globalAlpha = 1;
      } else {
        drawNebulaEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig, seeded);
      }
      break;
    }
    case 'nebula':
      drawNebulaEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig, seeded);
      break;
    case 'ribbons':
      drawRibbonsEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig);
      break;
    case 'mandala':
      drawMandalaEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig);
      break;
    case 'swarm':
      drawSwarmEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig, seeded);
      break;
    case 'horizon':
      drawHorizonEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig, seeded);
      break;
    case 'tunnel':
      drawTunnelEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig);
      break;
    case 'ferrofluid':
      drawFerrofluidEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig, seeded);
      break;
    case 'aurora':
      drawAuroraEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig, seeded);
      break;
    default:
      drawNebulaEngine(ctx, width, height, cx, cy, t, audio, effectiveConfig, seeded);
  }
  ctx.restore();

  // 3b. Beat shockwave ring
  if (audio.beat > 0.12) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const shockR = (1 - audio.beat) * Math.min(width, height) * 0.65 + 90;
    ctx.beginPath();
    ctx.arc(cx, cy, shockR, 0, Math.PI * 2);
    ctx.lineWidth = (3 + audio.beat * 8) * (Math.min(width, height) / 1080);
    ctx.strokeStyle = palette.highlightAlpha(audio.beat * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Optional Spectrum Overlay (Floor Bars / Circular Ring / Dual-Mirror Waveform)
  const specStyle = metadata.spectrumStyle || (config.showSpectrumArc ? 'bars' : 'off');
  if (specStyle !== 'off' && engineId !== 'horizon') {
    if (specStyle === 'ring') {
      drawCircularSpectrum(ctx, cx, cy, Math.min(width, height) * 0.27, audio, palette, effectiveGlow);
    } else if (specStyle === 'mirror') {
      drawMirrorWaveform(ctx, width, height, audio, palette, effectiveGlow);
    } else {
      drawSubtleFloorSpectrum(ctx, width, height, audio, palette, effectiveGlow);
    }
  }

  // 5. Cinematic vignette + beat flash + film grain
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.35,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(2, 4, 10, ${config.vignetteStrength.toFixed(2)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  if (audio.beat > 0.1) {
    ctx.fillStyle = palette.highlightAlpha(audio.beat * 0.1 * intensity);
    ctx.fillRect(0, 0, width, height);
  }

  if (grainAmount > 0.02) {
    drawFilmGrain(ctx, width, height, time, grainAmount);
  }

  // 5b. Optional RGB Chromatic Split on Beat
  const rgbSplit = Math.max(0, Math.min(1, fx.rgbSplit ?? 0));
  if (rgbSplit > 0.05 && audio.beat > 0.2) {
    const shift = Math.round(audio.beat * rgbSplit * 18 * (Math.min(width, height) / 1080));
    if (shift > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.22 * rgbSplit;
      ctx.drawImage(ctx.canvas, shift, 0);
      ctx.drawImage(ctx.canvas, -shift, 0);
      ctx.restore();
    }
  }

  // 6. Artist Title, Song Title & Album Art Overlay (scaled for 9:16, 1:1, 16:9, 4K)
  drawMetadataOverlay(
    ctx,
    width,
    height,
    time,
    duration,
    audio,
    config,
    metadata,
    albumArtImg
  );

  // 7. Synced Lyrics Overlay
  if (metadata.lyrics && metadata.lyrics.length > 0) {
    drawSyncedLyrics(ctx, width, height, time, audio, palette, metadata);
  }

  // 8. Multi-Account Social Media Handles / Links
  if (metadata.socialAccounts && metadata.socialAccounts.length > 0) {
    drawSocialAccounts(ctx, width, height, audio, palette, metadata);
  }

  // 9. Intro/Outro Fade Black Overlay
  if (fadeAlpha < 0.999) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0, 0, 0, ${(1 - Math.max(0, fadeAlpha)).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function drawAmbientClouds(ctx, w, h, t, audio, config, blobs) {
  const { palette, intensity } = config;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const b of blobs) {
    const px = ((b.cx + Math.sin(t * 0.25 + b.phase) * 0.08) % 1) * w;
    const py = ((b.cy + Math.cos(t * 0.21 + b.phase) * 0.08) % 1) * h;
    const rad = b.r * w * (0.85 + audio.bass * 0.35 * intensity);
    const colFn =
      b.colorIdx === 0
        ? palette.primaryAlpha
        : b.colorIdx === 1
        ? palette.secondaryAlpha
        : palette.accentAlpha;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, colFn(0.14 + audio.energy * 0.1));
    g.addColorStop(0.55, colFn(0.05));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

// 1. COSMIC NEBULA & STARFIELD
function drawNebulaEngine(ctx, w, h, cx, cy, t, audio, config, seeded) {
  const { palette, intensity, rotationDir } = config;
  ctx.globalCompositeOperation = 'screen';

  // Warp stars
  for (const s of seeded.stars) {
    const warp = ((s.z + t * 0.08 * (1 + audio.energy * 1.4)) % 1) || 0.01;
    const sx = cx + (s.x - 0.5) * (w / warp) * 0.6;
    const sy = cy + (s.y - 0.5) * (h / warp) * 0.6;
    if (sx < -50 || sx > w + 50 || sy < -50 || sy > h + 50) continue;

    const alpha = Math.min(1, (1 - warp) * 1.2) * (0.5 + audio.high * 0.5);
    const radius = s.size * (1.4 - warp) * (1 + audio.beat * 0.6);
    ctx.fillStyle = palette.highlightAlpha(alpha);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0.8, radius), 0, Math.PI * 2);
    ctx.fill();
  }

  // Concentric reactive energy rings
  const ringCount = 5;
  for (let r = 0; r < ringCount; r++) {
    const baseR = 110 + r * 85 + audio.bass * 90 * intensity;
    ctx.beginPath();
    const pts = 128;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2 + t * 0.25 * rotationDir * (r % 2 === 0 ? 1 : -1);
      const bandVal = audio.bands[(i + r * 7) % 64];
      const wave =
        Math.sin(a * (4 + r) + t * 1.4) * (18 + audio.mid * 45) +
        bandVal * 110 * intensity;
      const rad = baseR + wave;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.lineWidth = 2.5 + audio.beat * 3;
    ctx.strokeStyle =
      r % 2 === 0 ? palette.primaryAlpha(0.75) : palette.accentAlpha(0.65);
    ctx.shadowBlur = 24 * config.glowStrength;
    ctx.shadowColor = r % 2 === 0 ? palette.primary : palette.accent;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

// 2. LIQUID PRISM RIBBONS
function drawRibbonsEngine(ctx, w, h, cx, cy, t, audio, config) {
  const { palette, ribbonCount, intensity } = config;
  ctx.globalCompositeOperation = 'screen';

  for (let r = 0; r < ribbonCount; r++) {
    const progress = r / ribbonCount;
    const baseY = h * (0.25 + progress * 0.5);
    const colFn =
      r % 3 === 0
        ? palette.primaryAlpha
        : r % 3 === 1
        ? palette.secondaryAlpha
        : palette.accentAlpha;

    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const nx = i / steps;
      const x = nx * w;
      const bandIdx = Math.floor(nx * 63);
      const spec = audio.bands[bandIdx];
      const waveIdx = Math.floor(nx * 127);
      const wf = audio.waveform[waveIdx];

      const y =
        baseY +
        Math.sin(nx * 5.5 + t * (1.1 + progress * 0.5) + r * 1.3) *
          (75 + audio.bass * 140 * intensity) +
        Math.cos(nx * 11 - t * 1.7 + r) * (25 + audio.mid * 60) +
        wf * 90 * intensity +
        (spec - 0.2) * 130 * (r % 2 === 0 ? 1 : -1);

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.lineWidth = 4 + audio.bass * 8 + (r === 0 ? 4 : 0);
    ctx.strokeStyle = colFn(0.62 + audio.energy * 0.3);
    ctx.shadowBlur = 28 * config.glowStrength;
    ctx.shadowColor =
      r % 3 === 0 ? palette.primary : r % 3 === 1 ? palette.secondary : palette.accent;
    ctx.stroke();

    // Soft ribbon fill glow
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, baseY - 120, 0, h);
    g.addColorStop(0, colFn(0.11 + audio.energy * 0.08));
    g.addColorStop(0.6, 'rgba(0,0,0,0)');
    ctx.shadowBlur = 0;
    ctx.fillStyle = g;
    ctx.fill();
  }
}

// 3. SACRED MANDALA KALEIDOSCOPE
function drawMandalaEngine(ctx, w, h, cx, cy, t, audio, config) {
  const { palette, symmetry, intensity, rotationDir } = config;
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.18 * rotationDir);

  const maxR = Math.min(w, h) * 0.44;
  const sliceAngle = (Math.PI * 2) / symmetry;

  for (let s = 0; s < symmetry; s++) {
    ctx.save();
    ctx.rotate(s * sliceAngle);
    if (s % 2 === 1) ctx.scale(1, -1);

    // Outer geometric petals
    for (let layer = 0; layer < 3; layer++) {
      const band = audio.bands[(layer * 14 + s * 3) % 64];
      const r1 = maxR * (0.28 + layer * 0.24) * (1 + audio.bass * 0.25 * intensity);
      const r2 = r1 + 60 + band * 170 * intensity;
      const spread = sliceAngle * (0.48 + audio.mid * 0.25);

      ctx.beginPath();
      ctx.moveTo(r1 * 0.4, 0);
      ctx.quadraticCurveTo(
        r1 * Math.cos(spread * 0.5),
        r1 * Math.sin(spread * 0.5) + audio.high * 40,
        r2 * Math.cos(spread * 0.15),
        r2 * Math.sin(spread * 0.15)
      );
      ctx.quadraticCurveTo(
        r1 * Math.cos(-spread * 0.5),
        r1 * Math.sin(-spread * 0.5),
        r1 * 0.4,
        0
      );

      ctx.lineWidth = 2.5 + audio.beat * 2.5;
      ctx.strokeStyle =
        layer === 0
          ? palette.primaryAlpha(0.85)
          : layer === 1
          ? palette.secondaryAlpha(0.75)
          : palette.accentAlpha(0.75);
      ctx.fillStyle =
        layer === 0
          ? palette.primaryAlpha(0.08 + band * 0.12)
          : palette.secondaryAlpha(0.06 + band * 0.1);
      ctx.fill();
      ctx.stroke();
    }

    // Radial laser spoke
    const spokeLen = maxR * (0.45 + audio.bands[s % 64] * 0.65);
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(spokeLen, 0);
    ctx.strokeStyle = palette.highlightAlpha(0.45 + audio.beat * 0.5);
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.restore();
  }

  // Core halo
  const coreR = 55 + audio.bass * 65 * intensity;
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, coreR * 2);
  g.addColorStop(0, palette.highlightAlpha(0.9));
  g.addColorStop(0.4, palette.primaryAlpha(0.55));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, coreR * 2, 0, Math.PI * 2);
  ctx.fill();
}

// 4. BIOLUMINESCENT PARTICLE SWARM
function drawSwarmEngine(ctx, w, h, cx, cy, t, audio, config, seeded) {
  const { palette, intensity, rotationDir } = config;
  ctx.globalCompositeOperation = 'screen';

  const baseScale = Math.min(w, h) * 0.92;
  for (const p of seeded.particles) {
    const band = audio.bands[p.band];
    const angle =
      p.angle +
      t * p.speed * 0.45 * rotationDir +
      Math.sin(t * 0.9 + p.phase) * 0.6;
    const r =
      p.radius *
      baseScale *
      (0.72 + band * 0.55 * intensity + audio.beat * 0.14);

    const x = cx + Math.cos(angle) * r;
    const y =
      cy +
      Math.sin(angle) * r * (0.68 + Math.sin(t * 0.4 + p.orbitTilt) * 0.22);

    const sz = p.size * (0.7 + band * 1.9 + audio.beat * 0.7);
    const colFn =
      p.band % 3 === 0
        ? palette.primaryAlpha
        : p.band % 3 === 1
        ? palette.secondaryAlpha
        : palette.accentAlpha;

    const g = ctx.createRadialGradient(x, y, 0, x, y, sz * 2.4);
    g.addColorStop(0, palette.highlightAlpha(0.95));
    g.addColorStop(0.35, colFn(0.7));
    g.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, sz * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// 5. CYBER HORIZON & SUNBURST
function drawHorizonEngine(ctx, w, h, cx, cy, t, audio, config) {
  const { palette, intensity } = config;
  const horizonY = h * 0.54;

  // Segmented glowing sun
  const sunR = 195 + audio.bass * 45 * intensity;
  const sunGrad = ctx.createLinearGradient(0, horizonY - sunR, 0, horizonY + 20);
  sunGrad.addColorStop(0, palette.highlight);
  sunGrad.addColorStop(0.5, palette.accent);
  sunGrad.addColorStop(1, palette.primary);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, horizonY - 25, sunR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = sunGrad;
  ctx.fillRect(cx - sunR, horizonY - 25 - sunR, sunR * 2, sunR * 2);

  // Horizontal scanline cutouts
  ctx.fillStyle = palette.bgDeep;
  for (let i = 0; i < 9; i++) {
    const yCut = horizonY - 10 - i * 24;
    const cutH = 3 + (9 - i) * 1.3;
    ctx.fillRect(cx - sunR - 10, yCut, sunR * 2 + 20, cutH);
  }
  ctx.restore();

  // Audio-reactive mountain range on horizon
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  const segs = 64;
  for (let i = 0; i <= segs; i++) {
    const x = (i / segs) * w;
    const distFromCenter = Math.abs(i / segs - 0.5) * 2;
    const band = audio.bands[Math.floor(distFromCenter * 55)];
    const peak = (band * 210 + Math.sin(i * 0.6 + t) * 18) * (0.35 + distFromCenter * 0.85);
    ctx.lineTo(x, horizonY - peak);
  }
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fillStyle = palette.bgDeep;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.accent;
  ctx.shadowBlur = 20 * config.glowStrength;
  ctx.shadowColor = palette.accent;
  ctx.stroke();
  ctx.restore();

  // Perspective neon grid below horizon
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = palette.primaryAlpha(0.55 + audio.bass * 0.35);
  ctx.lineWidth = 2;

  const numLines = 24;
  for (let i = -numLines; i <= numLines; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 26, horizonY);
    ctx.lineTo(cx + i * 220, h);
    ctx.stroke();
  }

  const rows = 14;
  const scroll = (t * 0.65) % 1;
  for (let r = 0; r < rows; r++) {
    const p = (r + scroll) / rows;
    const y = horizonY + Math.pow(p, 2.2) * (h - horizonY);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.strokeStyle = palette.secondaryAlpha(0.2 + p * 0.65);
    ctx.stroke();
  }
  ctx.restore();
}

// 6. CHROMATIC TUNNEL WARP
function drawTunnelEngine(ctx, w, h, cx, cy, t, audio, config) {
  const { palette, symmetry, intensity, rotationDir } = config;
  ctx.globalCompositeOperation = 'screen';
  const sides = Math.max(5, Math.min(10, symmetry));
  const rings = 22;

  for (let r = 0; r < rings; r++) {
    const phase = ((r / rings) + t * 0.28) % 1;
    const depth = Math.pow(phase, 2.1);
    const radius = 35 + depth * (w * 0.68) * (1 + audio.bass * 0.22 * intensity);
    const rot = t * 0.35 * rotationDir + phase * 1.4 + audio.mid * 0.4;
    const wobbleX = Math.sin(t * 1.2 + phase * 4) * 65 * audio.mid;
    const wobbleY = Math.cos(t * 0.9 + phase * 3) * 45 * audio.bass;

    ctx.beginPath();
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2 + rot;
      const band = audio.bands[(s * 6 + r * 2) % 64];
      const rad = radius + band * 45 * depth * intensity;
      const x = cx + wobbleX + Math.cos(a) * rad;
      const y = cy + wobbleY + Math.sin(a) * rad;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const colFn =
      r % 3 === 0
        ? palette.primaryAlpha
        : r % 3 === 1
        ? palette.secondaryAlpha
        : palette.accentAlpha;
    ctx.lineWidth = 1.5 + depth * (4 + audio.beat * 4);
    ctx.strokeStyle = colFn(Math.min(1, phase * 1.4));
    ctx.stroke();
  }
}

// 7. FERROFLUID RESONANCE ORB
function drawFerrofluidEngine(ctx, w, h, cx, cy, t, audio, config, seeded) {
  const { palette, intensity, rotationDir } = config;
  ctx.globalCompositeOperation = 'screen';

  // Outer radial frequency spikes
  const bars = 96;
  const baseR = 210 + audio.bass * 55 * intensity;
  for (let i = 0; i < bars; i++) {
    const a = (i / bars) * Math.PI * 2 + t * 0.2 * rotationDir;
    const band = audio.bands[i % 64];
    const len = 18 + band * 210 * intensity + audio.beat * 35;

    const x1 = cx + Math.cos(a) * baseR;
    const y1 = cy + Math.sin(a) * baseR;
    const x2 = cx + Math.cos(a) * (baseR + len);
    const y2 = cy + Math.sin(a) * (baseR + len);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.strokeStyle =
      i % 2 === 0 ? palette.primaryAlpha(0.85) : palette.accentAlpha(0.85);
    ctx.stroke();
  }

  // Morphing ferrofluid core layers
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    const pts = 120;
    const rBase = baseR * (0.95 - layer * 0.18);
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const n1 = Math.sin(a * (5 + layer * 2) + t * (1.8 + layer * 0.5)) * (18 + audio.mid * 48);
      const n2 = Math.cos(a * (9 - layer) - t * 2.2) * (12 + audio.high * 34);
      const r = rBase + n1 + n2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle =
      layer === 0
        ? palette.primaryAlpha(0.32)
        : layer === 1
        ? palette.secondaryAlpha(0.42)
        : palette.highlightAlpha(0.5);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = layer === 2 ? palette.highlight : palette.accent;
    ctx.stroke();
  }

  // Floating embers
  for (let i = 0; i < 60; i++) {
    const s = seeded.stars[i];
    const ang = s.phase + t * 0.5 * s.z;
    const dist = baseR + 120 + ((s.x * 360 + t * 80) % 380);
    ctx.fillStyle = palette.highlightAlpha(0.65);
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(ang) * dist,
      cy + Math.sin(ang) * dist,
      s.size * (1 + audio.high),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

// 8. AURORA BOREALIS CURTAINS
function drawAuroraEngine(ctx, w, h, cx, cy, t, audio, config, seeded) {
  const { palette, intensity } = config;
  ctx.globalCompositeOperation = 'screen';

  // Twinkling stars
  for (let i = 0; i < 120; i++) {
    const s = seeded.stars[i];
    const alpha = 0.35 + 0.5 * Math.sin(t * 2 + s.phase) + audio.high * 0.3;
    ctx.fillStyle = palette.highlightAlpha(Math.min(1, alpha));
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h * 0.72, s.size * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical shimmering curtains
  const curtains = 4;
  for (let c = 0; c < curtains; c++) {
    const slices = 90;
    const baseY = h * (0.28 + c * 0.11);
    const colFn =
      c % 3 === 0
        ? palette.primaryAlpha
        : c % 3 === 1
        ? palette.secondaryAlpha
        : palette.accentAlpha;

    for (let i = 0; i < slices; i++) {
      const nx = i / slices;
      const x = nx * w;
      const band = audio.bands[Math.floor(nx * 63)];
      const wave =
        Math.sin(nx * 6 + t * 0.8 + c * 1.4) * 75 +
        Math.cos(nx * 13 - t * 1.1) * 32;
      const yTop = baseY + wave - band * 160 * intensity;
      const curtainH = 220 + band * 260 * intensity + audio.bass * 110;

      const grad = ctx.createLinearGradient(x, yTop, x, yTop + curtainH);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.25, colFn(0.22 + band * 0.28));
      grad.addColorStop(0.75, colFn(0.08));
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.fillStyle = grad;
      ctx.fillRect(x, yTop, w / slices + 2, curtainH);
    }
  }
}

function drawSubtleFloorSpectrum(ctx, w, h, audio, palette, glowStrength) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const count = 64;
  const barW = w / count;
  for (let i = 0; i < count; i++) {
    const val = audio.bands[i];
    const barH = 4 + val * 115;
    const x = i * barW;
    const grad = ctx.createLinearGradient(0, h - barH, 0, h);
    grad.addColorStop(0, palette.accentAlpha(0.75));
    grad.addColorStop(1, palette.primaryAlpha(0.15));
    ctx.fillStyle = grad;
    ctx.shadowBlur = 12 * glowStrength;
    ctx.shadowColor = palette.primary;
    ctx.fillRect(x + 3, h - barH, barW - 6, barH);
  }
  ctx.restore();
}

function drawCircularSpectrum(ctx, cx, cy, baseR, audio, palette, glowStrength) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const count = 64;
  const radius = baseR * (1 + audio.beat * 0.08);
  ctx.shadowBlur = 14 * glowStrength;
  ctx.shadowColor = palette.primary;
  ctx.lineWidth = Math.max(3, baseR * 0.022);
  ctx.lineCap = 'round';

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI * 0.5;
    const len = 8 + audio.bands[i] * baseR * 0.72;
    ctx.strokeStyle = i % 2 === 0 ? palette.primaryAlpha(0.85) : palette.accentAlpha(0.85);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.lineTo(cx + Math.cos(a) * (radius + len), cy + Math.sin(a) * (radius + len));
    ctx.stroke();
  }
  ctx.restore();
}

function drawMirrorWaveform(ctx, w, h, audio, palette, glowStrength) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const count = 64;
  const barW = w / count;
  const midY = h * 0.5;
  ctx.shadowBlur = 14 * glowStrength;
  ctx.shadowColor = palette.accent;

  for (let i = 0; i < count; i++) {
    const val = audio.bands[i];
    const halfH = 4 + val * (h * 0.22);
    const x = i * barW;
    ctx.fillStyle = i % 2 === 0 ? palette.primaryAlpha(0.55) : palette.accentAlpha(0.55);
    ctx.fillRect(x + 4, midY - halfH, barW - 8, halfH * 2);
  }
  ctx.restore();
}

// METADATA & ALBUM ART OVERLAY (5 Randomized Layouts)
function drawMetadataOverlay(ctx, w, h, time, duration, audio, config, metadata, albumArtImg) {
  const songTitle = (metadata.songTitle || '').trim();
  const artistTitle = (metadata.artistTitle || '').trim();
  const hasText = songTitle.length > 0 || artistTitle.length > 0;
  const hasArt = Boolean(albumArtImg);

  if (!hasText && !hasArt) return;

  const { overlayLayout, palette } = config;
  const artScale = Math.max(0.4, Math.min(2.2, Number(metadata.albumArtScale) || 1));
  const fontFamily = (metadata.fontFamily || '').trim();
  const pulse = 1 + audio.beat * 0.045 + audio.bass * 0.025;
  const titleBounce = metadata.titleBounce ? 1 + audio.beat * 0.055 : 1;
  const dragX = (Number(metadata.overlayOffsetX) || 0) * w;
  const dragY = (Number(metadata.overlayOffsetY) || 0) * h;
  const gradText = Boolean(metadata.gradientText);

  ctx.save();
  ctx.translate(dragX, dragY);
  ctx.globalCompositeOperation = 'source-over';

  if (overlayLayout === 'spinning-vinyl') {
    const discR = 88 * artScale * pulse;
    const x = 68 + discR;
    const y = h - 68 - discR;

    drawVinylDisc(ctx, x, y, discR, time * 0.9, albumArtImg, palette);

    if (hasText) {
      const tx = x + discR + 36;
      drawTitleBlock(ctx, tx, y - 6, songTitle, artistTitle, 'left', palette, 54 * titleBounce, 30 * titleBounce, fontFamily, gradText);
    }
  } else if (overlayLayout === 'centered-monolith') {
    const artSize = 210 * artScale * pulse;
    const cx = w * 0.5;
    const artY = hasText ? h * 0.44 - artSize * 0.5 : h * 0.5 - artSize * 0.5;

    if (hasArt) {
      drawRoundedAlbumArt(ctx, cx - artSize * 0.5, artY, artSize, 26, albumArtImg, palette, audio);
    }
    if (hasText) {
      const textY = hasArt ? Math.min(h - 90, artY + artSize + 64) : h * 0.5;
      drawTitleBlock(ctx, cx, textY, songTitle, artistTitle, 'center', palette, 62, 34, fontFamily, gradText);
    }
  } else if (overlayLayout === 'editorial-corner') {
    const pad = 76;
    const artSize = 148 * artScale * pulse;
    if (hasArt) {
      drawRoundedAlbumArt(ctx, w - pad - artSize, pad, artSize, 20, albumArtImg, palette, audio);
    }
    if (hasText) {
      drawTitleBlock(ctx, pad, h - pad - 24, songTitle, artistTitle, 'left', palette, 64, 32, fontFamily, gradText);
    }
  } else if (overlayLayout === 'cinema-bar') {
    const artSize = 104 * artScale * pulse;
    const barH = Math.max(146, hasArt ? artSize + 40 : 146);
    const barY = h - barH - 46;
    const barX = 76;
    const barW = w - 152;

    drawGlassPanel(ctx, barX, barY, barW, barH, 24, palette);

    if (hasArt) {
      drawRoundedAlbumArt(
        ctx,
        barX + 24,
        barY + (barH - artSize) * 0.5,
        artSize,
        16,
        albumArtImg,
        palette,
        audio
      );
    }
    if (hasText) {
      const tx = hasArt ? barX + 48 + artSize : barX + 36;
      drawTitleBlock(ctx, tx, barY + barH * 0.48, songTitle, artistTitle, 'left', palette, 46, 26, fontFamily, gradText);
    }

    // Progress pill inside cinema bar
    if (duration > 0) {
      const prog = Math.max(0, Math.min(1, time / duration));
      const px = hasArt ? barX + 48 + artSize : barX + 36;
      const pw = barW - (hasArt ? 88 + artSize : 72);
      const py = barY + barH - 22;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      roundRectPath(ctx, px, py, pw, 5, 3);
      ctx.fill();
      ctx.fillStyle = palette.accent;
      roundRectPath(ctx, px, py, Math.max(6, pw * prog), 5, 3);
      ctx.fill();
    }
  } else {
    // Default: 'glass-card' (Bottom-left floating Aero Glass card)
    const cardX = 72;
    const artSize = 128 * artScale * pulse;
    const cardH = Math.max(160, hasArt ? artSize + 32 : 160);
    const cardY = h - cardH - 64;
    const cardW = hasText ? Math.max(760, (hasArt ? artSize + 580 : 760)) : Math.max(176, artSize + 36);

    drawGlassPanel(ctx, cardX, cardY, cardW, cardH, 24, palette);

    if (hasArt) {
      drawRoundedAlbumArt(
        ctx,
        cardX + 18,
        cardY + (cardH - artSize) * 0.5,
        artSize,
        16,
        albumArtImg,
        palette,
        audio
      );
    }
    if (hasText) {
      const tx = hasArt ? cardX + 40 + artSize : cardX + 32;
      drawTitleBlock(ctx, tx, cardY + cardH * 0.5, songTitle, artistTitle, 'left', palette, 44, 26, fontFamily);
    }
  }

  ctx.restore();
}

function drawGlassPanel(ctx, x, y, w, h, r, palette) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(10, 14, 24, 0.58)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();

  // Subtle top glossy highlight
  const g = ctx.createLinearGradient(x, y, x, y + h * 0.45);
  g.addColorStop(0, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function drawRoundedAlbumArt(ctx, x, y, size, r, img, palette, audio) {
  ctx.save();
  ctx.shadowBlur = 24 + audio.beat * 26;
  ctx.shadowColor = palette.primary;
  roundRectPath(ctx, x, y, size, size, r);
  ctx.fillStyle = 'rgba(15, 20, 34, 0.9)';
  ctx.fill();
  ctx.clip();

  if (img) {
    // Cover crop
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.max(size / iw, size / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, x + (size - dw) * 0.5, y + (size - dh) * 0.5, dw, dh);
  }
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, x, y, size, size, r);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.stroke();
  ctx.restore();
}

function drawVinylDisc(ctx, cx, cy, r, angle, img, palette) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Outer vinyl
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0c0f16';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = palette.primaryAlpha(0.75);
  ctx.stroke();

  // Grooves
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let gr = r * 0.48; gr < r * 0.92; gr += 7) {
    ctx.beginPath();
    ctx.arc(0, 0, gr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Center label (album art or gradient)
  const labelR = r * 0.44;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, labelR, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    ctx.drawImage(img, -labelR, -labelR, labelR * 2, labelR * 2);
  } else {
    const g = ctx.createLinearGradient(-labelR, -labelR, labelR, labelR);
    g.addColorStop(0, palette.primary);
    g.addColorStop(1, palette.accent);
    ctx.fillStyle = g;
    ctx.fillRect(-labelR, -labelR, labelR * 2, labelR * 2);
  }
  ctx.restore();

  // Spindle hole
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#07090e';
  ctx.fill();
  ctx.restore();
}

function drawTitleBlock(ctx, x, cy, songTitle, artistTitle, align, palette, songPx, artistPx, customFont = '', gradText = false) {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 14;

  const hasBoth = songTitle && artistTitle;
  const songY = hasBoth ? cy - artistPx * 0.62 : cy;
  const artistY = hasBoth ? cy + songPx * 0.62 : cy;
  const fontStack = customFont
    ? `"${customFont}", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`
    : `"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`;

  if (songTitle) {
    ctx.font = `700 ${songPx}px ${fontStack}`;
    if (gradText) {
      const g = ctx.createLinearGradient(x - 200, songY - songPx * 0.5, x + 300, songY + songPx * 0.5);
      g.addColorStop(0, palette.highlight);
      g.addColorStop(0.5, '#FFFFFF');
      g.addColorStop(1, palette.accent);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = '#FFFFFF';
    }
    ctx.fillText(songTitle, x, songY, 980);
  }
  if (artistTitle) {
    ctx.font = `500 ${artistPx}px ${fontStack}`;
    ctx.fillStyle = palette.highlight;
    ctx.fillText(artistTitle, x, artistY, 980);
  }
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawFilmGrain(ctx, w, h, time, amount) {
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = `rgba(255,255,255,${(0.06 * amount).toFixed(3)})`;
  const count = Math.floor(140 * amount);
  let seed = Math.floor(time * 60) ^ 0x517cc1b7;
  for (let i = 0; i < count; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const gx = (seed % 10000) / 10000 * w;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const gy = (seed % 10000) / 10000 * h;
    ctx.fillRect(gx, gy, 3, 3);
  }
  ctx.restore();
}

function drawSyncedLyrics(ctx, w, h, time, audio, palette, metadata) {
  const active = getActiveLyric(metadata.lyrics, time);
  if (!active) return;

  const uiScale = Math.min(w, h) / 1080;
  const fontSize = Math.round(46 * uiScale * (1 + audio.beat * 0.04));
  const customFont = (metadata.fontFamily || '').trim();
  const fontStack = customFont
    ? `"${customFont}", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`
    : `"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`;

  const y = h > w ? h * 0.24 : h * 0.16;

  ctx.save();
  ctx.font = `700 ${fontSize}px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = palette.primary;
  ctx.shadowBlur = 18 + audio.beat * 20;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(active.text, w * 0.5, y, w * 0.86);
  ctx.restore();
}

function drawCustomBackground(ctx, w, h, bgMedia, audio) {
  const el = bgMedia.el;
  const iw = el.videoWidth || el.naturalWidth || el.width;
  const ih = el.videoHeight || el.naturalHeight || el.height;
  if (!iw || !ih) return;

  const zoom = 1 + audio.beat * 0.04 + audio.bass * 0.025;
  const scale = Math.max(w / iw, h / ih) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;

  ctx.save();
  if (bgMedia.blur > 0) {
    ctx.filter = `blur(${bgMedia.blur}px)`;
  }
  ctx.drawImage(el, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
  ctx.filter = 'none';

  if (bgMedia.dim > 0) {
    ctx.fillStyle = `rgba(6, 9, 16, ${Math.min(0.95, bgMedia.dim).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawSocialAccounts(ctx, w, h, audio, palette, metadata) {
  const accounts = metadata.socialAccounts;
  const pos = metadata.socialPosition || 'top-left';
  const uiScale = Math.min(w, h) / 1080;
  const fontSize = Math.round(22 * uiScale);
  const customFont = (metadata.fontFamily || '').trim();
  const fontStack = customFont
    ? `"${customFont}", "Segoe UI Variable Text", "Segoe UI", sans-serif`
    : `"Segoe UI Variable Text", "Segoe UI", sans-serif`;

  ctx.save();
  ctx.font = `600 ${fontSize}px ${fontStack}`;
  ctx.textBaseline = 'middle';

  const items = layoutSocialAccounts(accounts, w, h, pos, (text) => ctx.measureText(text).width);
  items.forEach((item) => {
    const { x, y, width: pillW, height: pillH } = item;
    // Glass pill with subtle beat-reactive border glow
    roundRectPath(ctx, x, y, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.62)';
    ctx.fill();
    ctx.lineWidth = 1.5 + audio.beat * 1.2;
    ctx.strokeStyle = audio.beat > 0.25
      ? palette.accentAlpha(0.45 + audio.beat * 0.45)
      : 'rgba(255, 255, 255, 0.24)';
    ctx.stroke();

    // Vector platform icon
    if (item.platform !== null) drawSocialIcon(ctx, item.platform, x + item.iconX, y + pillH * 0.5, item.iconR);

    // Handle / link text
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(item.label, x + item.textX, y + pillH * 0.5);
  });

  ctx.restore();
}
