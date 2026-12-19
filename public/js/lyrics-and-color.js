/**
 * Synced Lyrics (.lrc) Parser & Album Art Color Extractor
 */

export function parseLRC(text) {
  if (!text || typeof text !== 'string') return [];
  const lines = text.split(/\r?\n/);
  const entries = [];
  const timeRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const matches = [...rawLine.matchAll(timeRegex)];
    if (matches.length === 0) continue;
    const lyricText = rawLine.replace(timeRegex, '').trim();
    if (!lyricText) continue;

    for (const m of matches) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const msRaw = m[3] || '0';
      const ms = msRaw.length === 3 ? parseInt(msRaw, 10) / 1000 : parseInt(msRaw, 10) / 100;
      const time = min * 60 + sec + ms;
      entries.push({ time, text: lyricText });
    }
  }

  return entries.sort((a, b) => a.time - b.time);
}

export function getActiveLyric(lyrics, time) {
  if (!lyrics || lyrics.length === 0) return null;
  let active = null;
  for (let i = 0; i < lyrics.length; i++) {
    if (lyrics[i].time <= time) {
      active = lyrics[i];
    } else {
      break;
    }
  }
  return active;
}

/**
 * Extracts dominant vibrant colors from an HTMLImageElement
 * and returns a compatible palette object.
 */
export function extractPaletteFromImage(img) {
  if (!img) return null;
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, 48, 48);
  const data = ctx.getImageData(0, 0, 48, 48).data;

  // Hue histogram (24 buckets of 15 degrees)
  const buckets = Array.from({ length: 24 }, () => ({ weight: 0, hSum: 0, sSum: 0 }));

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (d < 0.08 || l < 0.08 || l > 0.94) continue;

    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;

    const bucketIdx = Math.floor(h / 15) % 24;
    const w = s * (1 - Math.abs(l - 0.5) * 1.4);
    buckets[bucketIdx].weight += w;
    buckets[bucketIdx].hSum += h * w;
    buckets[bucketIdx].sSum += s * w;
  }

  const sorted = buckets
    .map((b, idx) => ({
      idx,
      weight: b.weight,
      hue: b.weight > 0 ? b.hSum / b.weight : idx * 15,
    }))
    .sort((a, b) => b.weight - a.weight);

  const h1 = sorted[0].weight > 0 ? sorted[0].hue : 200;
  const h2 = sorted[1].weight > 0 ? sorted[1].hue : (h1 + 45) % 360;
  const h3 = sorted[2].weight > 0 ? sorted[2].hue : (h1 + 175) % 360;
  const h4 = (h1 + 210) % 360;

  const hsl = (h, s, l, a = 1) => {
    const hue = ((h % 360) + 360) % 360;
    return a >= 1
      ? `hsl(${hue.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%)`
      : `hsla(${hue.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${a.toFixed(3)})`;
  };

  return {
    baseHue: h1,
    bgDeep: hsl(h1, 38, 4.5),
    bgMid: hsl(h2, 42, 10),
    primary: hsl(h1, 82, 58),
    primaryAlpha: (a) => hsl(h1, 82, 58, a),
    secondary: hsl(h2, 82, 58),
    secondaryAlpha: (a) => hsl(h2, 82, 58, a),
    accent: hsl(h3, 88, 65),
    accentAlpha: (a) => hsl(h3, 88, 65, a),
    highlight: hsl(h4, 92, 76),
    highlightAlpha: (a) => hsl(h4, 92, 76, a),
    swatches: [
      hsl(h1, 82, 58),
      hsl(h2, 82, 58),
      hsl(h3, 88, 65),
      hsl(h4, 92, 76),
    ],
  };
}
