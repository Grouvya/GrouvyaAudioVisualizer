/**
 * Integrated Local AI Director
 * 1. Offline Audio Feature & Mood Analyzer (BPM, Energy, Brightness, Bass Ratio)
 * 2. Semantic Prompt + Audio-Matched Neural/Heuristic Visualizer Generator
 * 3. Optional Local Ollama (127.0.0.1:11434) enhancement with instant offline fallback
 */
import { mixToMono } from './audio-engine.js';
import {
  VISUAL_ENGINES,
  OVERLAY_LAYOUTS,
  mulberry32,
  generatePalette,
} from './randomizer.js';

export function analyzeAudioProfile(audioBuffer) {
  if (!audioBuffer) return null;
  const mono = mixToMono(audioBuffer);
  const sr = audioBuffer.sampleRate;
  const len = mono.length;

  // Compute RMS energy, zero-crossing rate (brightness), and onset envelope
  const hop = Math.max(256, Math.floor(sr * 0.02)); // ~20ms hops
  const frames = Math.min(4500, Math.floor(len / hop)); // up to 90s analyzed
  const env = new Float32Array(frames);

  let totalSq = 0;
  let totalZcr = 0;
  let lowPassSum = 0;
  let highPassSum = 0;
  let lp = 0;
  let prevSample = 0;

  for (let f = 0; f < frames; f++) {
    const start = f * hop;
    let sumSq = 0;
    for (let i = 0; i < hop; i++) {
      const s = mono[start + i];
      sumSq += s * s;
      totalSq += s * s;
      if ((s >= 0 && prevSample < 0) || (s < 0 && prevSample >= 0)) {
        totalZcr++;
      }
      // Simple 1-pole split for bass vs treble energy
      lp = lp * 0.94 + s * 0.06;
      const hp = s - lp;
      lowPassSum += lp * lp;
      highPassSum += hp * hp;
      prevSample = s;
    }
    env[f] = Math.sqrt(sumSq / hop);
  }

  const totalSamplesAnalyzed = frames * hop;
  const rms = Math.sqrt(totalSq / Math.max(1, totalSamplesAnalyzed));
  const zcr = totalZcr / Math.max(1, totalSamplesAnalyzed); // ~0.01..0.25
  const bassRatio = lowPassSum / Math.max(1e-9, lowPassSum + highPassSum);

  // Estimate BPM via onset flux autocorrelation
  const flux = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    flux[f] = Math.max(0, env[f] - env[f - 1]);
  }
  const hopSec = hop / sr;
  const minLag = Math.max(1, Math.floor((60 / 172) / hopSec));
  const maxLag = Math.min(frames - 1, Math.ceil((60 / 72) / hopSec));
  let bestLag = Math.floor((60 / 120) / hopSec);
  let bestCorr = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    const limit = frames - lag;
    for (let i = 0; i < limit; i++) {
      corr += flux[i] * flux[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  const bpm = Math.round(60 / (bestLag * hopSec));

  // Classify mood
  const energyNorm = Math.min(1, rms * 4.2);
  const brightnessNorm = Math.min(1, zcr * 8.5);
  let mood = 'Melodic & Balanced';
  if (energyNorm > 0.65 && bassRatio > 0.52) mood = 'Heavy Bass / Trap';
  else if (energyNorm > 0.6 && bpm >= 122) mood = 'High-Energy Electronic';
  else if (energyNorm < 0.35 && brightnessNorm < 0.45) mood = 'Chill / Ambient';
  else if (bpm >= 100 && bpm <= 124 && brightnessNorm > 0.42) mood = 'Synthwave / Groove';
  else if (bassRatio > 0.58) mood = 'Deep Sub / Phonk';

  return {
    bpm,
    energy: energyNorm,
    brightness: brightnessNorm,
    bassRatio,
    mood,
  };
}

const VIBE_KEYWORDS = [
  { keys: ['cyber', 'neon', 'synth', 'retro', '80s', 'vapor', 'arcade'], engines: ['horizon', 'tunnel', 'ribbons'], hueRange: [280, 340] },
  { keys: ['space', 'cosmic', 'galaxy', 'star', 'nebula', 'universe', 'night'], engines: ['nebula', 'swarm', 'aurora'], hueRange: [215, 275] },
  { keys: ['fire', 'lava', 'hot', 'rage', 'phonk', 'trap', 'dark', 'metal', 'bass'], engines: ['ferrofluid', 'tunnel', 'nebula'], hueRange: [345, 35] },
  { keys: ['chill', 'calm', 'ambient', 'ocean', 'water', 'lofi', 'dream', 'soft'], engines: ['aurora', 'ribbons', 'swarm'], hueRange: [165, 225] },
  { keys: ['psychedelic', 'trippy', 'sacred', 'mandala', 'acid', 'kaleidoscope', 'rave'], engines: ['mandala', 'tunnel', 'swarm'], hueRange: [260, 320] },
  { keys: ['gold', 'luxury', 'sunset', 'warm', 'sun'], engines: ['horizon', 'ribbons', 'ferrofluid'], hueRange: [25, 55] },
  { keys: ['emerald', 'forest', 'nature', 'aurora', 'matrix', 'bio'], engines: ['aurora', 'swarm', 'mandala'], hueRange: [115, 165] },
];

const GEORGIAN_MOODS = {
  'Melodic & Balanced': 'მელოდიური და დაბალანსებული',
  'Heavy Bass / Trap': 'მძიმე ბასი / ტრეპი',
  'High-Energy Electronic': 'ენერგიული ელექტრონული',
  'Chill / Ambient': 'მშვიდი / ემბიენტი',
  'Synthwave / Groove': 'სინთვეივი / გრუვი',
  'Deep Sub / Phonk': 'ღრმა ბასი / ფონკი',
};

export async function generateAIVisualConfig({
  audioProfile,
  promptText = '',
  useOllama = false,
  locks = {},
  currentConfig = null,
}) {
  const seed = Math.floor(Math.random() * 0xffffffff);
  const rng = mulberry32(seed);
  const cleanPrompt = promptText.trim().toLowerCase();

  // Optional local Ollama query
  if (useOllama && cleanPrompt.length > 0) {
    const ollamaRes = await tryLocalOllama(cleanPrompt, audioProfile);
    if (ollamaRes) {
      const palette = buildPaletteFromHue(ollamaRes.baseHue ?? rng() * 360, rng);
      const config = {
        seed,
        seedHex: seed.toString(16).toUpperCase().padStart(8, '0'),
        engineId: ollamaRes.engineId,
        overlayLayout: ollamaRes.overlayLayout,
        palette,
        speed: ollamaRes.speed ?? (0.8 + rng() * 0.7),
        intensity: ollamaRes.intensity ?? (0.9 + rng() * 0.45),
        symmetry: [6, 8, 10, 12, 16][Math.floor(rng() * 5)],
        ribbonCount: 5 + Math.floor(rng() * 6),
        particleCount: 280 + Math.floor(rng() * 200),
        glowStrength: 0.75 + rng() * 0.55,
        rotationDir: rng() > 0.5 ? 1 : -1,
        centerOffsetX: (rng() - 0.5) * 0.06,
        centerOffsetY: (rng() - 0.5) * 0.05,
        showSpectrumArc: rng() > 0.3,
        vignetteStrength: 0.45 + rng() * 0.25,
      };
      const aiSummary = `Ollama AI: ${ollamaRes.reason || cleanPrompt}`;
      return { config, aiSummary, aiSummaries: { en: aiSummary, ka: aiSummary } };
    }
  }

  // Built-in Local Audio + Semantic AI Director
  let candidateEngines = VISUAL_ENGINES.map((e) => e.id);
  let preferredHue = null;
  const reasons = [];

  if (audioProfile) {
    reasons.push(`${audioProfile.bpm} BPM`, audioProfile.mood);
    if (audioProfile.mood === 'Heavy Bass / Trap' || audioProfile.mood === 'Deep Sub / Phonk') {
      candidateEngines = ['ferrofluid', 'tunnel', 'nebula', 'horizon'];
    } else if (audioProfile.mood === 'High-Energy Electronic') {
      candidateEngines = ['tunnel', 'mandala', 'swarm', 'nebula'];
    } else if (audioProfile.mood === 'Chill / Ambient') {
      candidateEngines = ['aurora', 'ribbons', 'swarm', 'nebula'];
    } else if (audioProfile.mood === 'Synthwave / Groove') {
      candidateEngines = ['horizon', 'ribbons', 'tunnel', 'mandala'];
    }
  }

  if (cleanPrompt) {
    for (const rule of VIBE_KEYWORDS) {
      if (rule.keys.some((k) => cleanPrompt.includes(k))) {
        candidateEngines = rule.engines;
        const [hMin, hMax] = rule.hueRange;
        preferredHue = hMax >= hMin
          ? hMin + rng() * (hMax - hMin)
          : (hMin + rng() * (360 - hMin + hMax)) % 360;
        reasons.push(`"${promptText.trim()}"`);
        break;
      }
    }
  }

  const engineId =
    locks.engine && currentConfig
      ? currentConfig.engineId
      : candidateEngines[Math.floor(rng() * candidateEngines.length)];
  const overlayLayout =
    locks.layout && currentConfig
      ? currentConfig.overlayLayout
      : OVERLAY_LAYOUTS[Math.floor(rng() * OVERLAY_LAYOUTS.length)].id;

  const palette =
    locks.palette && currentConfig
      ? currentConfig.palette
      : preferredHue !== null
      ? buildPaletteFromHue(preferredHue, rng)
      : generatePalette(rng);

  const energyBoost = audioProfile ? audioProfile.energy * 0.45 : 0.2;
  const bpmFactor = audioProfile ? Math.max(0.7, Math.min(1.5, audioProfile.bpm / 118)) : 1.0;

  const config = {
    seed,
    seedHex: seed.toString(16).toUpperCase().padStart(8, '0'),
    engineId,
    overlayLayout,
    palette,
    speed: Number((bpmFactor * (0.82 + rng() * 0.45)).toFixed(2)),
    intensity: Number((0.85 + energyBoost + rng() * 0.35).toFixed(2)),
    symmetry: [6, 8, 10, 12, 16][Math.floor(rng() * 5)],
    ribbonCount: 5 + Math.floor(rng() * 6),
    particleCount: 280 + Math.floor(rng() * 200),
    glowStrength: 0.7 + rng() * 0.6,
    rotationDir: rng() > 0.5 ? 1 : -1,
    centerOffsetX: (rng() - 0.5) * 0.06,
    centerOffsetY: (rng() - 0.5) * 0.05,
    showSpectrumArc: rng() > 0.3,
    vignetteStrength: 0.45 + rng() * 0.28,
  };

  const engineObj = VISUAL_ENGINES.find((e) => e.id === engineId);
  const summary = (locale) => {
    const localizedReasons = locale === 'ka'
      ? reasons.map((reason) => GEORGIAN_MOODS[reason] || reason)
      : reasons;
    return localizedReasons.length > 0
      ? `AI: ${localizedReasons.join(' • ')} → ${engineObj?.[locale] || engineId}`
      : `AI ${locale === 'ka' ? 'რეჟისორი' : 'Director'} → ${engineObj?.[locale] || engineId}`;
  };

  const aiSummaries = { en: summary('en'), ka: summary('ka') };
  return { config, aiSummary: aiSummaries.en, aiSummaries };
}

function buildPaletteFromHue(baseHue, rng) {
  const hsl = (h, s, l, a = 1) => {
    const hue = ((h % 360) + 360) % 360;
    return a >= 1
      ? `hsl(${hue.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%)`
      : `hsla(${hue.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${a.toFixed(3)})`;
  };
  const h1 = baseHue;
  const h2 = baseHue + 38 + rng() * 35;
  const h3 = baseHue + 165 + rng() * 40;
  const h4 = baseHue - 25;
  const sat = 80 + rng() * 18;

  return {
    baseHue,
    bgDeep: hsl(h1, 38, 4.5),
    bgMid: hsl(h2, 42, 10.5),
    primary: hsl(h1, sat, 60),
    primaryAlpha: (a) => hsl(h1, sat, 60, a),
    secondary: hsl(h2, sat, 58),
    secondaryAlpha: (a) => hsl(h2, sat, 58, a),
    accent: hsl(h3, Math.min(100, sat + 6), 65),
    accentAlpha: (a) => hsl(h3, Math.min(100, sat + 6), 65, a),
    highlight: hsl(h4, 92, 76),
    highlightAlpha: (a) => hsl(h4, 92, 76, a),
    swatches: [
      hsl(h1, sat, 60),
      hsl(h2, sat, 58),
      hsl(h3, Math.min(100, sat + 6), 65),
      hsl(h4, 92, 76),
    ],
  };
}

async function tryLocalOllama(prompt, audioProfile) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2400);
    const engineIds = VISUAL_ENGINES.map((e) => e.id).join(', ');
    const layoutIds = OVERLAY_LAYOUTS.map((l) => l.id).join(', ');

    const res = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'llama3.2',
        stream: false,
        format: 'json',
        prompt: `Pick a music visualizer config as JSON with keys: engineId (one of: ${engineIds}), overlayLayout (one of: ${layoutIds}), baseHue (0-360), speed (0.6-1.6), intensity (0.8-1.5), reason (short 4 word summary). User vibe: "${prompt}". Audio: ${audioProfile ? `${audioProfile.bpm} BPM, ${audioProfile.mood}` : 'unknown'}.`,
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const parsed = JSON.parse(data.response);
    if (
      VISUAL_ENGINES.some((e) => e.id === parsed.engineId) &&
      OVERLAY_LAYOUTS.some((l) => l.id === parsed.overlayLayout)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
