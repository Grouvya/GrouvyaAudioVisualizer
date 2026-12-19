/**
 * Procedural Randomizer & Color Harmony Engine
 * Generates unique, cohesive visual configurations every time a track loads
 * or when the user clicks Randomize.
 */

export const VISUAL_ENGINES = [
  { id: 'nebula', en: 'Cosmic Nebula & Starfield', ka: 'კოსმოსური ნებულა და ვარსკვლავები' },
  { id: 'ribbons', en: 'Liquid Prism Ribbons', ka: 'თხევადი პრიზმული ლენტები' },
  { id: 'mandala', en: 'Sacred Mandala Kaleidoscope', ka: 'საკრალური მანდალას კალეიდოსკოპი' },
  { id: 'swarm', en: 'Bioluminescent Swarm', ka: 'ბიოლუმინესცენტური ნაწილაკები' },
  { id: 'horizon', en: 'Cyber Horizon & Sunburst', ka: 'კიბერ ჰორიზონტი და მზე' },
  { id: 'tunnel', en: 'Chromatic Tunnel Warp', ka: 'ქრომატული გვირაბი' },
  { id: 'ferrofluid', en: 'Ferrofluid Resonance Orb', ka: 'ფეროფლუიდური სფერო' },
  { id: 'aurora', en: 'Aurora Borealis Curtains', ka: 'ჩრდილოეთის ციალი' },
  { id: 'shader-fractal', en: 'GPU Fractal Plasma (WebGL2)', ka: 'GPU ფრაქტალური პლაზმა' },
  { id: 'shader-vortex', en: 'GPU Kaleido Vortex (WebGL2)', ka: 'GPU კალეიდო მორევი' },
  { id: 'shader-3d-terrain', en: '3D Audio Terrain Flyover (WebGL2)', ka: '3D აუდიო ლანდშაფტი' },
  { id: 'shader-3d-monolith', en: '3D Reflective Monolith (WebGL2)', ka: '3D მონოლითის კრისტალი' },
  { id: 'shader-custom', en: 'Custom GLSL Shader (WebGL2)', ka: 'მორგებული GLSL შეიდერი' },
];

export const OVERLAY_LAYOUTS = [
  { id: 'glass-card', en: 'Floating Glass Card', ka: 'მცურავი შუშის ბარათი' },
  { id: 'spinning-vinyl', en: 'Spinning Vinyl Disc', ka: 'მბრუნავი ვინილის ფირფიტა' },
  { id: 'editorial-corner', en: 'Editorial Minimal', ka: 'მინიმალისტური კუთხე' },
  { id: 'centered-monolith', en: 'Centered Monolith', ka: 'ცენტრალური მონოლითი' },
  { id: 'cinema-bar', en: 'Cinema Bottom Bar', ka: 'კინო-პანელი ქვემოთ' },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hsl(h, s, l, a = 1) {
  const hue = ((h % 360) + 360) % 360;
  return a >= 1
    ? `hsl(${hue.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%)`
    : `hsla(${hue.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${a.toFixed(3)})`;
}

export function generatePalette(rng) {
  const schemes = [
    // Analogous neon
    (h) => [h, h + 32, h + 65, h - 28],
    // Triadic vibrant
    (h) => [h, h + 120, h + 240, h + 30],
    // Split complementary
    (h) => [h, h + 150, h + 210, h + 45],
    // Cyberpunk duotone + highlight
    (h) => [h, h + 175, h + 20, h + 195],
    // Sunset / Aurora warmth
    (h) => [h, h + 45, h + 95, h - 40],
  ];

  const baseHue = rng() * 360;
  const scheme = schemes[Math.floor(rng() * schemes.length)];
  const [h1, h2, h3, h4] = scheme(baseHue);

  const sat = 76 + rng() * 22;
  const bgHue = h1 + (rng() * 40 - 20);

  return {
    baseHue,
    bgDeep: hsl(bgHue, 35 + rng() * 25, 4 + rng() * 3),
    bgMid: hsl(h2, 40 + rng() * 25, 9 + rng() * 5),
    primary: hsl(h1, sat, 58 + rng() * 10),
    primaryAlpha: (a) => hsl(h1, sat, 58, a),
    secondary: hsl(h2, sat, 56 + rng() * 12),
    secondaryAlpha: (a) => hsl(h2, sat, 56, a),
    accent: hsl(h3, Math.min(100, sat + 8), 64 + rng() * 10),
    accentAlpha: (a) => hsl(h3, Math.min(100, sat + 8), 64, a),
    highlight: hsl(h4, 90, 74),
    highlightAlpha: (a) => hsl(h4, 90, 74, a),
    swatches: [
      hsl(h1, sat, 58),
      hsl(h2, sat, 58),
      hsl(h3, Math.min(100, sat + 8), 65),
      hsl(h4, 90, 74),
    ],
  };
}

export function generateRandomConfig(options = {}) {
  const seed =
    typeof options.seed === 'number'
      ? options.seed
      : Math.floor(Math.random() * 0xffffffff);
  const rng = mulberry32(seed);

  const engine =
    options.forceEngine && VISUAL_ENGINES.some((e) => e.id === options.forceEngine)
      ? options.forceEngine
      : VISUAL_ENGINES[Math.floor(rng() * VISUAL_ENGINES.length)].id;

  const overlayLayout =
    options.forceLayout && OVERLAY_LAYOUTS.some((l) => l.id === options.forceLayout)
      ? options.forceLayout
      : OVERLAY_LAYOUTS[Math.floor(rng() * OVERLAY_LAYOUTS.length)].id;

  const palette = options.forcePalette || generatePalette(rng);

  return {
    seed,
    seedHex: seed.toString(16).toUpperCase().padStart(8, '0'),
    engineId: engine,
    overlayLayout,
    palette,
    speed: 0.7 + rng() * 0.9,
    intensity: 0.85 + rng() * 0.5,
    symmetry: [6, 8, 10, 12, 16][Math.floor(rng() * 5)],
    ribbonCount: 5 + Math.floor(rng() * 6),
    particleCount: 260 + Math.floor(rng() * 220),
    glowStrength: 0.65 + rng() * 0.65,
    rotationDir: rng() > 0.5 ? 1 : -1,
    centerOffsetX: (rng() - 0.5) * 0.08,
    centerOffsetY: (rng() - 0.5) * 0.06,
    showSpectrumArc: rng() > 0.35,
    vignetteStrength: 0.45 + rng() * 0.3,
  };
}
