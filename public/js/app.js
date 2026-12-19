import {
  parseID3v2,
  createAudioFeatureState,
  updateAudioFeatures,
  mixToMono,
} from './audio-engine.js';
import {
  VISUAL_ENGINES,
  OVERLAY_LAYOUTS,
  generateRandomConfig,
} from './randomizer.js';
import { renderVisualizerFrame } from './visualizers.js';
import {
  isWebCodecsSupported,
  exportFullHDVideo,
  exportWebMVideo,
  triggerDownload,
} from './exporter.js';
import { getWebMMimeType } from './media-recorder-export.js';
import {
  analyzeAudioProfile,
  generateAIVisualConfig,
} from './ai-director.js';
import {
  parseLRC,
  extractPaletteFromImage,
} from './lyrics-and-color.js';
import { sharedShaderRenderer } from './webgl-shaders.js';
import { I18N } from './i18n.js';
import { getSocialPlatform } from './social-icons.js';

// DOM Elements
const canvas = document.getElementById('visualizerCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const canvasFrame = document.getElementById('canvasFrame');

const audioDropZone = document.getElementById('audioDropZone');
const audioFileInput = document.getElementById('audioFileInput');
const audioFileLabel = document.getElementById('audioFileLabel');
const audioMetaBadge = document.getElementById('audioMetaBadge');
const liveAudioBtn = document.getElementById('liveAudioBtn');
const sysAudioBtn = document.getElementById('sysAudioBtn');
const batchQueueBanner = document.getElementById('batchQueueBanner');
const batchQueueText = document.getElementById('batchQueueText');
const runBatchBtn = document.getElementById('runBatchBtn');

const songTitleInput = document.getElementById('songTitleInput');
const artistTitleInput = document.getElementById('artistTitleInput');
const artFileInput = document.getElementById('artFileInput');
const artPreviewImg = document.getElementById('artPreviewImg');
const artPlaceholder = document.querySelector('.art-placeholder');
const matchArtColorsBtn = document.getElementById('matchArtColorsBtn');
const clearArtBtn = document.getElementById('clearArtBtn');
const artSizeSlider = document.getElementById('artSizeSlider');
const artSizeValue = document.getElementById('artSizeValue');
const fontSelect = document.getElementById('fontSelect');
const fontFileInput = document.getElementById('fontFileInput');
const lrcFileInput = document.getElementById('lrcFileInput');
const tapSyncBtn = document.getElementById('tapSyncBtn');
const tapSyncPanel = document.getElementById('tapSyncPanel');
const pasteLyricsInput = document.getElementById('pasteLyricsInput');
const stampLyricBtn = document.getElementById('stampLyricBtn');
const saveLrcBtn = document.getElementById('saveLrcBtn');
const clearLrcBtn = document.getElementById('clearLrcBtn');
const lyricsCountBadge = document.getElementById('lyricsCountBadge');
const socialPlatformSelect = document.getElementById('socialPlatformSelect');
const socialHandleInput = document.getElementById('socialHandleInput');
const addSocialBtn = document.getElementById('addSocialBtn');
const socialPosSelect = document.getElementById('socialPosSelect');
const socialAccountsList = document.getElementById('socialAccountsList');
const resetOverlayPosBtn = document.getElementById('resetOverlayPosBtn');
const bgDropZone = document.getElementById('bgDropZone');
const bgFileLabel = document.getElementById('bgFileLabel');
const bgFileInput = document.getElementById('bgFileInput');
const clearBgBtn = document.getElementById('clearBgBtn');
const bgDimSlider = document.getElementById('bgDimSlider');
const bgDimValue = document.getElementById('bgDimValue');
const bgBlurSlider = document.getElementById('bgBlurSlider');
const bgBlurValue = document.getElementById('bgBlurValue');

const aiPromptInput = document.getElementById('aiPromptInput');
const aiRandomizeBtn = document.getElementById('aiRandomizeBtn');
const aiStatusPill = document.getElementById('aiStatusPill');
const prevVizBtn = document.getElementById('prevVizBtn');
const nextVizBtn = document.getElementById('nextVizBtn');
const randomizeBtn = document.getElementById('randomizeBtn');
const engineSelect = document.getElementById('engineSelect');
const layoutSelect = document.getElementById('layoutSelect');
const lockEngineChk = document.getElementById('lockEngineChk');
const lockLayoutChk = document.getElementById('lockLayoutChk');
const lockPaletteChk = document.getElementById('lockPaletteChk');
const paletteSwatches = document.getElementById('paletteSwatches');
const seedBadge = document.getElementById('seedBadge');
const reactivitySlider = document.getElementById('reactivitySlider');
const reactivityValue = document.getElementById('reactivityValue');

const fxGlowSlider = document.getElementById('fxGlowSlider');
const fxGlowValue = document.getElementById('fxGlowValue');
const fxTrailSlider = document.getElementById('fxTrailSlider');
const fxTrailValue = document.getElementById('fxTrailValue');
const fxGrainSlider = document.getElementById('fxGrainSlider');
const fxGrainValue = document.getElementById('fxGrainValue');
const fxRgbSlider = document.getElementById('fxRgbSlider');
const fxRgbValue = document.getElementById('fxRgbValue');
const titleBounceChk = document.getElementById('titleBounceChk');
const gradientTextChk = document.getElementById('gradientTextChk');
const toggleShaderEditorBtn = document.getElementById('toggleShaderEditorBtn');
const shaderEditorPanel = document.getElementById('shaderEditorPanel');
const customShaderInput = document.getElementById('customShaderInput');
const compileShaderBtn = document.getElementById('compileShaderBtn');
const shaderStatusText = document.getElementById('shaderStatusText');
const spectrumSelect = document.getElementById('spectrumSelect');
const evolveSelect = document.getElementById('evolveSelect');
const snapshotBtn = document.getElementById('snapshotBtn');
const popoutBtn = document.getElementById('popoutBtn');

const presetNameInput = document.getElementById('presetNameInput');
const savePresetBtn = document.getElementById('savePresetBtn');
const presetSelect = document.getElementById('presetSelect');
const deletePresetBtn = document.getElementById('deletePresetBtn');
const exportProjectBtn = document.getElementById('exportProjectBtn');
const importProjectInput = document.getElementById('importProjectInput');

const playPauseBtn = document.getElementById('playPauseBtn');
const playIcon = document.getElementById('playIcon');
const waveformCanvas = document.getElementById('waveformCanvas');
const waveformCtx = waveformCanvas.getContext('2d');
const seekSlider = document.getElementById('seekSlider');
const timeCurrent = document.getElementById('timeCurrent');
const timeTotal = document.getElementById('timeTotal');

const resSelect = document.getElementById('resSelect');
const clipSelect = document.getElementById('clipSelect');
const fadeSelect = document.getElementById('fadeSelect');
const fpsSelect = document.getElementById('fpsSelect');
const qualitySelect = document.getElementById('qualitySelect');
const exportBtn = document.getElementById('exportBtn');
const exportProgressBar = document.getElementById('exportProgressBar');
const exportStatusText = document.getElementById('exportStatusText');
const exportPercentText = document.getElementById('exportPercentText');
const exportProgressFill = document.getElementById('exportProgressFill');
const cancelExportBtn = document.getElementById('cancelExportBtn');
const emptyStateOverlay = document.getElementById('emptyStateOverlay');

const langToggle = document.getElementById('langToggle');
const opacitySlider = document.getElementById('opacitySlider');
const opacityValue = document.getElementById('opacityValue');
const accentDots = document.getElementById('accentDots');

// State
let lang = navigator.language?.startsWith('ka') ? 'ka' : 'en';
let visualConfig = generateRandomConfig();
let albumArtImg = null;
let albumArtObjectUrl = null;
let activeFontFamily = '';
const loadedFontFamilies = new Map();
let parsedLyrics = [];
let tapSyncIndex = 0;
let socialAccounts = loadSavedSocials();
let configHistory = [visualConfig];
let historyIndex = 0;
let batchFiles = [];
let bgMediaEl = null;
let bgMediaUrl = null;
let overlayOffsetX = 0;
let overlayOffsetY = 0;
let isDraggingOverlay = false;
let dragStartX = 0;
let dragStartY = 0;
let dragBaseOffsetX = 0;
let dragBaseOffsetY = 0;

let audioCtx = null;
let analyser = null;
let audioBuffer = null;
let audioProfile = null;
let aiSummaries = null;
let sourceNode = null;
let liveStream = null;
let liveSourceNode = null;
let isLiveMode = false;
let isPlaying = false;
let playStartCtxTime = 0;
let pauseOffset = 0;
let freqBytes = new Uint8Array(1024);
let timeBytes = new Uint8Array(128);
const audioFeatureState = createAudioFeatureState();

let exportAbortController = null;
let lastFrameTime = performance.now();
let lastLiveEvolveTime = 0;

const isOutputOnly = new URLSearchParams(window.location.search).get('output') === '1';
const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('grouvya_viz_sync') : null;
let remoteFrameState = null;

function init() {
  if (isOutputOnly) {
    document.body.classList.add('output-only');
    if (syncChannel) {
      syncChannel.onmessage = (ev) => {
        remoteFrameState = ev.data;
        if (remoteFrameState?.width && remoteFrameState?.height) {
          if (canvas.width !== remoteFrameState.width || canvas.height !== remoteFrameState.height) {
            canvas.width = remoteFrameState.width;
            canvas.height = remoteFrameState.height;
            canvasFrame.style.aspectRatio = `${remoteFrameState.width} / ${remoteFrameState.height}`;
          }
        }
      };
    }
    requestAnimationFrame(renderOutputOnlyLoop);
    return;
  }

  populateSelects();
  loadSystemFonts();
  refreshPresetsDropdown();
  renderSocialAccountsList();
  applyLanguage();
  syncConfigToUI();
  setupAppearanceControls();
  setupEvents();
  updateCanvasDimensions();
  requestAnimationFrame(renderLoop);
}

async function loadSystemFonts() {
  try {
    const res = await fetch('/api/system-fonts');
    if (!res.ok) return;
    const fonts = await res.json();
    for (const f of fonts) {
      const opt = document.createElement('option');
      opt.value = `sys:${f.file}`;
      opt.textContent = f.label;
      fontSelect.appendChild(opt);
    }
  } catch {
    // ignore if unavailable
  }
}

async function applySelectedFont(val) {
  if (!val) {
    activeFontFamily = '';
    return;
  }
  if (loadedFontFamilies.has(val)) {
    activeFontFamily = loadedFontFamilies.get(val);
    return;
  }
  if (val.startsWith('sys:')) {
    const file = val.slice(4);
    const familyName = `GrouvyaPCFont_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    try {
      const ff = new FontFace(familyName, `url("/api/system-font?file=${encodeURIComponent(file)}")`);
      await ff.load();
      document.fonts.add(ff);
      loadedFontFamilies.set(val, familyName);
      activeFontFamily = familyName;
    } catch (err) {
      console.error('Failed to load PC font:', err);
    }
  }
}

function populateSelects() {
  engineSelect.innerHTML = '';
  for (const e of VISUAL_ENGINES) {
    const opt = document.createElement('option');
    opt.value = e.id;
    opt.textContent = e[lang];
    engineSelect.appendChild(opt);
  }

  layoutSelect.innerHTML = '';
  for (const l of OVERLAY_LAYOUTS) {
    const opt = document.createElement('option');
    opt.value = l.id;
    opt.textContent = l[lang];
    layoutSelect.appendChild(opt);
  }
}

function applyLanguage() {
  const dict = I18N[lang];
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    if (el === audioFileLabel && el.dataset.loaded) return;
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (dict[key]) el.setAttribute('placeholder', dict[key]);
  });
  for (const attr of ['title', 'alt']) {
    document.querySelectorAll(`[data-i18n-${attr}]`).forEach((el) => {
      const key = el.getAttribute(`data-i18n-${attr}`);
      if (dict[key]) el.setAttribute(attr, dict[key]);
    });
  }
  const currentEngine = engineSelect.value || visualConfig.engineId;
  const currentLayout = layoutSelect.value || visualConfig.overlayLayout;
  populateSelects();
  engineSelect.value = currentEngine;
  layoutSelect.value = currentLayout;
  langToggle.textContent = lang === 'en' ? 'EN / ქარ' : 'ქარ / EN';
  liveAudioBtn.textContent = isLiveMode ? dict.stop : dict.mic;
  if (!bgMediaEl) bgFileLabel.textContent = dict.bgDrop;
  updateLyricsCount();
  if (presetSelect.options.length) presetSelect.options[0].textContent = dict.selectPreset;
  if (batchFiles.length) batchQueueText.textContent = `${batchFiles.length} ${dict.tracksQueued}`;
  renderSocialAccountsList();
  if (aiSummaries && !aiStatusPill.classList.contains('hidden')) aiStatusPill.textContent = aiSummaries[lang];
  syncConfigToUI();
}

function updateLyricsCount() {
  const lines = pasteLyricsInput.value.split(/\r?\n/).filter((line) => line.trim()).length;
  lyricsCountBadge.textContent = tapSyncIndex > 0
    ? `${parsedLyrics.length} / ${lines} ${I18N[lang].stamped}`
    : `${parsedLyrics.length} ${I18N[lang].lines}`;
}

function syncConfigToUI() {
  engineSelect.value = visualConfig.engineId;
  layoutSelect.value = visualConfig.overlayLayout;
  seedBadge.textContent = `${I18N[lang].seedLabel.toUpperCase()} #${visualConfig.seedHex}`;

  paletteSwatches.innerHTML = '';
  for (const color of visualConfig.palette.swatches) {
    const div = document.createElement('div');
    div.className = 'swatch';
    div.style.background = color;
    paletteSwatches.appendChild(div);
  }
}

function updateCanvasDimensions() {
  const [wStr, hStr] = (resSelect.value || '1920x1080').split('x');
  const w = Number(wStr) || 1920;
  const h = Number(hStr) || 1080;
  canvas.width = w;
  canvas.height = h;
  canvasFrame.style.aspectRatio = `${w} / ${h}`;
}

function setupAppearanceControls() {
  const savedOpacity = localStorage.getItem('grouvya_viz_opacity') || '62';
  const savedAccent = localStorage.getItem('grouvya_viz_accent') || '#60CDFF';

  opacitySlider.value = savedOpacity;
  opacityValue.textContent = `${savedOpacity}%`;
  document.documentElement.style.setProperty('--glass-alpha', (Number(savedOpacity) / 100).toFixed(2));

  document.documentElement.style.setProperty('--accent', savedAccent);
  accentDots.querySelectorAll('.dot').forEach((dot) => {
    dot.classList.toggle('active', dot.dataset.color === savedAccent);
  });

  opacitySlider.addEventListener('input', () => {
    const v = opacitySlider.value;
    opacityValue.textContent = `${v}%`;
    document.documentElement.style.setProperty('--glass-alpha', (Number(v) / 100).toFixed(2));
    localStorage.setItem('grouvya_viz_opacity', v);
  });

  accentDots.addEventListener('click', (e) => {
    const dot = e.target.closest('.dot');
    if (!dot) return;
    const col = dot.dataset.color;
    document.documentElement.style.setProperty('--accent', col);
    accentDots.querySelectorAll('.dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    localStorage.setItem('grouvya_viz_accent', col);
  });
}

function getLocks() {
  return {
    engine: lockEngineChk.checked,
    layout: lockLayoutChk.checked,
    palette: lockPaletteChk.checked,
  };
}

function getFXSettings() {
  return {
    glowMult: Number(fxGlowSlider.value) / 100,
    trailAlpha: Number(fxTrailSlider.value) / 100,
    grain: Number(fxGrainSlider.value) / 100,
    rgbSplit: Number(fxRgbSlider.value) / 100,
  };
}

function setupEvents() {
  langToggle.addEventListener('click', () => {
    lang = lang === 'en' ? 'ka' : 'en';
    applyLanguage();
  });

  resSelect.addEventListener('change', updateCanvasDimensions);

  // Audio file drop & browse (single or batch)
  audioDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    audioDropZone.classList.add('drag-over');
  });
  audioDropZone.addEventListener('dragleave', () => {
    audioDropZone.classList.remove('drag-over');
  });
  audioDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    audioDropZone.classList.remove('drag-over');
    const files = [...(e.dataTransfer?.files || [])];
    handleAudioFiles(files);
  });
  audioFileInput.addEventListener('change', () => {
    const files = [...(audioFileInput.files || [])];
    handleAudioFiles(files);
  });

  runBatchBtn.addEventListener('click', startBatchExport);
  liveAudioBtn.addEventListener('click', () => toggleLiveAudio(false));
  sysAudioBtn.addEventListener('click', () => toggleLiveAudio(true));

  // Custom Background Photo / Video (Click or Drag & Drop)
  const handleBgFile = (file) => {
    if (!file) return;
    clearBackgroundMedia();
    bgFileLabel.textContent = file.name;
    bgMediaUrl = URL.createObjectURL(file);
    if (file.type.startsWith('video/')) {
      const vid = document.createElement('video');
      vid.src = bgMediaUrl;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.play().catch(() => {});
      bgMediaEl = vid;
    } else {
      const img = new Image();
      img.src = bgMediaUrl;
      bgMediaEl = img;
    }
  };
  bgDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    bgDropZone.classList.add('drag-over');
  });
  bgDropZone.addEventListener('dragleave', () => {
    bgDropZone.classList.remove('drag-over');
  });
  bgDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    bgDropZone.classList.remove('drag-over');
    handleBgFile(e.dataTransfer?.files?.[0]);
  });
  bgFileInput.addEventListener('change', () => {
    handleBgFile(bgFileInput.files?.[0]);
  });
  clearBgBtn.addEventListener('click', clearBackgroundMedia);
  bgDimSlider.addEventListener('input', () => {
    bgDimValue.textContent = `${bgDimSlider.value}%`;
  });
  bgBlurSlider.addEventListener('input', () => {
    bgBlurValue.textContent = `${bgBlurSlider.value}px`;
  });

  // Canvas Drag-and-Drop for Overlay Position & Multi-Social Accounts
  addSocialBtn.addEventListener('click', addSocialAccount);
  socialHandleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSocialAccount();
    }
  });

  resetOverlayPosBtn.addEventListener('click', () => {
    overlayOffsetX = 0;
    overlayOffsetY = 0;
  });
  canvas.addEventListener('pointerdown', (e) => {
    isDraggingOverlay = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragBaseOffsetX = overlayOffsetX;
    dragBaseOffsetY = overlayOffsetY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!isDraggingOverlay) return;
    const rect = canvas.getBoundingClientRect();
    overlayOffsetX = Math.max(-0.45, Math.min(0.45, dragBaseOffsetX + (e.clientX - dragStartX) / rect.width));
    overlayOffsetY = Math.max(-0.45, Math.min(0.45, dragBaseOffsetY + (e.clientY - dragStartY) / rect.height));
  });
  canvas.addEventListener('pointerup', (e) => {
    isDraggingOverlay = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
  });

  // Album art upload & color match
  artFileInput.addEventListener('change', () => {
    const file = artFileInput.files?.[0];
    if (!file) return;
    setAlbumArtFromUrl(URL.createObjectURL(file));
  });

  matchArtColorsBtn.addEventListener('click', () => {
    if (!albumArtImg) return;
    const pal = extractPaletteFromImage(albumArtImg);
    if (pal) {
      visualConfig.palette = pal;
      syncConfigToUI();
    }
  });

  clearArtBtn.addEventListener('click', clearAlbumArt);

  artSizeSlider.addEventListener('input', () => {
    artSizeValue.textContent = `${artSizeSlider.value}%`;
  });

  reactivitySlider.addEventListener('input', () => {
    reactivityValue.textContent = `${reactivitySlider.value}%`;
  });

  fxGlowSlider.addEventListener('input', () => {
    fxGlowValue.textContent = `${fxGlowSlider.value}%`;
  });
  fxTrailSlider.addEventListener('input', () => {
    fxTrailValue.textContent = `${fxTrailSlider.value}%`;
  });
  fxGrainSlider.addEventListener('input', () => {
    fxGrainValue.textContent = `${fxGrainSlider.value}%`;
  });
  fxRgbSlider.addEventListener('input', () => {
    fxRgbValue.textContent = `${fxRgbSlider.value}%`;
  });

  snapshotBtn.addEventListener('click', () => {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const safeSong = (songTitleInput.value || 'Visualizer').replace(/[\\/:*?"<>|]/g, '').trim();
      const safeArtist = (artistTitleInput.value || '').replace(/[\\/:*?"<>|]/g, '').trim();
      const name = safeArtist ? `${safeArtist} - ${safeSong} [Thumbnail].png` : `${safeSong} [Thumbnail].png`;
      triggerDownload(blob, name);
    }, 'image/png');
  });

  popoutBtn.addEventListener('click', () => {
    window.open('/?output=1', 'GrouvyaBroadcastOutput', 'width=1280,height=720');
  });

  fontSelect.addEventListener('change', () => {
    applySelectedFont(fontSelect.value);
  });

  fontFileInput.addEventListener('change', async () => {
    const file = fontFileInput.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const familyName = `GrouvyaUploadFont_${Date.now()}`;
      const ff = new FontFace(familyName, buf);
      await ff.load();
      document.fonts.add(ff);

      const key = `upload:${file.name}:${Date.now()}`;
      loadedFontFamilies.set(key, familyName);
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `★ ${file.name.replace(/\.[^/.]+$/, '')}`;
      fontSelect.insertBefore(opt, fontSelect.children[1] || null);
      fontSelect.value = key;
      activeFontFamily = familyName;
    } catch (err) {
      console.error('Failed to load custom font file:', err);
      alert(I18N[lang].fontError);
    }
  });

  // Synced Lyrics (.lrc) & Tap-to-Sync
  lrcFileInput.addEventListener('change', async () => {
    const file = lrcFileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    parsedLyrics = parseLRC(text);
    tapSyncIndex = 0;
    updateLyricsCount();
  });

  tapSyncBtn.addEventListener('click', () => {
    tapSyncPanel.classList.toggle('hidden');
  });

  pasteLyricsInput.addEventListener('input', () => {
    tapSyncIndex = 0;
    parsedLyrics = [];
    updateLyricsCount();
  });

  stampLyricBtn.addEventListener('click', () => {
    const lines = pasteLyricsInput.value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (tapSyncIndex >= lines.length) return;
    const time = getPlaybackTime();
    parsedLyrics.push({ time, text: lines[tapSyncIndex] });
    parsedLyrics.sort((a, b) => a.time - b.time);
    tapSyncIndex++;
    updateLyricsCount();
  });

  saveLrcBtn.addEventListener('click', () => {
    if (parsedLyrics.length === 0) return;
    const lrcText = parsedLyrics
      .map((entry) => {
        const m = Math.floor(entry.time / 60);
        const s = (entry.time % 60).toFixed(2).padStart(5, '0');
        return `[${String(m).padStart(2, '0')}:${s}] ${entry.text}`;
      })
      .join('\n');
    const safeSong = (songTitleInput.value || 'lyrics').replace(/[\\/:*?"<>|]/g, '').trim();
    triggerDownload(new Blob([lrcText], { type: 'text/plain;charset=utf-8' }), `${safeSong}.lrc`);
  });

  toggleShaderEditorBtn.addEventListener('click', () => {
    shaderEditorPanel.classList.toggle('hidden');
  });

  compileShaderBtn.addEventListener('click', () => {
    const res = sharedShaderRenderer.setCustomFragmentShader(customShaderInput.value);
    if (res.ok) {
      shaderStatusText.style.color = '#34D399';
      shaderStatusText.textContent = I18N[lang].shaderCompiled;
      visualConfig.engineId = 'shader-custom';
      syncConfigToUI();
    } else {
      shaderStatusText.style.color = '#FB7185';
      shaderStatusText.textContent = res.error;
    }
  });

  clearLrcBtn.addEventListener('click', () => {
    parsedLyrics = [];
    tapSyncIndex = 0;
    updateLyricsCount();
    lrcFileInput.value = '';
    pasteLyricsInput.value = '';
  });

  // AI Smart Randomize, History & pure Randomize (respecting locks)
  aiRandomizeBtn.addEventListener('click', runAIRandomize);

  prevVizBtn.addEventListener('click', () => {
    if (historyIndex > 0) {
      historyIndex--;
      visualConfig = configHistory[historyIndex];
      syncConfigToUI();
      updateHistoryButtons();
    }
  });

  nextVizBtn.addEventListener('click', () => {
    if (historyIndex < configHistory.length - 1) {
      historyIndex++;
      visualConfig = configHistory[historyIndex];
      syncConfigToUI();
      updateHistoryButtons();
    }
  });

  randomizeBtn.addEventListener('click', () => {
    const locks = getLocks();
    const next = generateRandomConfig({
      forceEngine: locks.engine ? visualConfig.engineId : undefined,
      forceLayout: locks.layout ? visualConfig.overlayLayout : undefined,
      forcePalette: locks.palette ? visualConfig.palette : undefined,
    });
    pushHistory(next);
    aiStatusPill.classList.add('hidden');
    syncConfigToUI();
  });

  engineSelect.addEventListener('change', () => {
    visualConfig.engineId = engineSelect.value;
  });

  layoutSelect.addEventListener('change', () => {
    visualConfig.overlayLayout = layoutSelect.value;
  });

  // Presets
  savePresetBtn.addEventListener('click', saveCurrentPreset);
  presetSelect.addEventListener('change', () => {
    if (presetSelect.value) loadPreset(presetSelect.value);
  });
  deletePresetBtn.addEventListener('click', () => {
    if (presetSelect.value) deletePreset(presetSelect.value);
  });

  exportProjectBtn.addEventListener('click', exportProjectJson);
  importProjectInput.addEventListener('change', async () => {
    const file = importProjectInput.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      importProjectJson(data);
    } catch (err) {
      alert(`${I18N[lang].projectError}: ${err.message}`);
    }
    importProjectInput.value = '';
  });

  // Transport
  playPauseBtn.addEventListener('click', togglePlayPause);
  seekSlider.addEventListener('input', () => {
    if (!audioBuffer) return;
    const targetTime = (Number(seekSlider.value) / 1000) * audioBuffer.duration;
    seekTo(targetTime);
  });

  // Export
  exportBtn.addEventListener('click', startExport);
  cancelExportBtn.addEventListener('click', () => {
    exportAbortController?.abort();
  });

  // Keyboard shortcuts & Live VJ Mode (1-9 engines, 0 beat strobe)
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space' && audioBuffer) {
      e.preventDefault();
      togglePlayPause();
    } else if (e.key === 'r' || e.key === 'R') {
      randomizeBtn.click();
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (VISUAL_ENGINES[idx]) {
        visualConfig.engineId = VISUAL_ENGINES[idx].id;
        syncConfigToUI();
      }
    } else if (e.key === '0') {
      audioFeatureState.beat = 1.0;
    }
  });
}

function pushHistory(cfg) {
  configHistory = configHistory.slice(0, historyIndex + 1);
  configHistory.push(cfg);
  if (configHistory.length > 25) {
    configHistory.shift();
  }
  historyIndex = configHistory.length - 1;
  visualConfig = cfg;
  updateHistoryButtons();
}

function updateHistoryButtons() {
  prevVizBtn.disabled = historyIndex <= 0;
  nextVizBtn.disabled = historyIndex >= configHistory.length - 1;
}

function handleAudioFiles(files) {
  if (!files || files.length === 0) return;
  if (files.length > 1) {
    batchFiles = files;
    batchQueueText.textContent = `${files.length} ${I18N[lang].tracksQueued}`;
    batchQueueBanner.classList.remove('hidden');
  } else {
    batchFiles = [];
    batchQueueBanner.classList.add('hidden');
  }
  loadAudioFile(files[0]);
}

function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.25;
    freqBytes = new Uint8Array(analyser.frequencyBinCount);
    timeBytes = new Uint8Array(128);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

async function toggleLiveAudio(useSystemAudio = false) {
  if (isLiveMode) {
    stopLiveAudio();
    return;
  }
  try {
    stopPlayback();
    ensureAudioContext();
    if (useSystemAudio) {
      liveStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const audioTracks = liveStream.getAudioTracks();
      if (audioTracks.length === 0) {
        liveStream.getTracks().forEach((t) => t.stop());
        throw new Error(I18N[lang].noSystemAudio);
      }
      liveSourceNode = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
    } else {
      liveStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      liveSourceNode = audioCtx.createMediaStreamSource(liveStream);
    }
    liveSourceNode.connect(analyser);
    isLiveMode = true;
    liveAudioBtn.classList.add('live-active');
    sysAudioBtn.classList.add('live-active');
    liveAudioBtn.textContent = I18N[lang].stop;
    emptyStateOverlay.classList.add('hidden');
  } catch (err) {
    alert(`${I18N[lang].captureError}: ${err.message}`);
  }
}

function stopLiveAudio() {
  if (liveSourceNode) {
    try {
      liveSourceNode.disconnect();
    } catch {
      // ignore
    }
    liveSourceNode = null;
  }
  if (liveStream) {
    liveStream.getTracks().forEach((t) => t.stop());
    liveStream = null;
  }
  isLiveMode = false;
  liveAudioBtn.classList.remove('live-active');
  sysAudioBtn.classList.remove('live-active');
  liveAudioBtn.textContent = I18N[lang].mic;
}

function clearBackgroundMedia() {
  if (bgMediaUrl) {
    URL.revokeObjectURL(bgMediaUrl);
    bgMediaUrl = null;
  }
  if (bgMediaEl && bgMediaEl.tagName === 'VIDEO') {
    bgMediaEl.pause();
  }
  bgMediaEl = null;
  bgFileInput.value = '';
  bgFileLabel.textContent = I18N[lang].bgDrop;
}

async function loadAudioFile(file) {
  if (isLiveMode) stopLiveAudio();
  stopPlayback();
  pauseOffset = 0;

  audioFileLabel.textContent = file.name;
  audioFileLabel.dataset.loaded = 'true';
  emptyStateOverlay.classList.add('hidden');

  const arrayBuffer = await file.arrayBuffer();
  const id3 = parseID3v2(arrayBuffer);
  const baseName = file.name.replace(/\.[^/.]+$/, '');
  songTitleInput.value = id3.title || baseName;
  artistTitleInput.value = id3.artist || '';

  if (id3.albumArtUrl) {
    setAlbumArtFromUrl(id3.albumArtUrl);
  }

  ensureAudioContext();
  audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));

  drawWaveformScrubber(audioBuffer);
  audioMetaBadge.textContent = `${formatTime(audioBuffer.duration)} • ${(audioBuffer.sampleRate / 1000).toFixed(1)}kHz`;
  audioMetaBadge.classList.remove('hidden');
  timeTotal.textContent = formatTime(audioBuffer.duration);
  timeCurrent.textContent = '00:00';
  seekSlider.value = '0';

  playPauseBtn.disabled = false;
  seekSlider.disabled = false;
  exportBtn.disabled = false;

  audioProfile = analyzeAudioProfile(audioBuffer);
  await runAIRandomize();

  startPlayback();
}

function drawWaveformScrubber(buffer) {
  const w = waveformCanvas.width;
  const h = waveformCanvas.height;
  waveformCtx.clearRect(0, 0, w, h);
  const mono = mixToMono(buffer);
  const step = Math.max(1, Math.floor(mono.length / w));
  waveformCtx.fillStyle = 'rgba(96, 205, 255, 0.55)';
  for (let x = 0; x < w; x++) {
    let peak = 0;
    const start = x * step;
    for (let i = 0; i < step; i += 8) {
      const v = Math.abs(mono[start + i] || 0);
      if (v > peak) peak = v;
    }
    const barH = Math.max(2, peak * h * 0.9);
    waveformCtx.fillRect(x, (h - barH) * 0.5, 1, barH);
  }
}

async function runAIRandomize() {
  aiRandomizeBtn.disabled = true;
  try {
    const { config, aiSummaries: summaries } = await generateAIVisualConfig({
      audioProfile,
      promptText: aiPromptInput.value,
      useOllama: true,
      locks: getLocks(),
      currentConfig: visualConfig,
    });
    pushHistory(config);
    syncConfigToUI();
    aiSummaries = summaries;
    aiStatusPill.textContent = aiSummaries[lang];
    aiStatusPill.classList.remove('hidden');
  } finally {
    aiRandomizeBtn.disabled = false;
  }
}

function setAlbumArtFromUrl(url) {
  if (albumArtObjectUrl && albumArtObjectUrl !== url) {
    URL.revokeObjectURL(albumArtObjectUrl);
  }
  albumArtObjectUrl = url;

  const img = new Image();
  img.onload = () => {
    albumArtImg = img;
    artPreviewImg.src = url;
    artPreviewImg.classList.remove('hidden');
    artPlaceholder.classList.add('hidden');
  };
  img.src = url;
}

function clearAlbumArt() {
  if (albumArtObjectUrl) {
    URL.revokeObjectURL(albumArtObjectUrl);
    albumArtObjectUrl = null;
  }
  albumArtImg = null;
  artPreviewImg.src = '';
  artPreviewImg.classList.add('hidden');
  artPlaceholder.classList.remove('hidden');
  artFileInput.value = '';
}

function startPlayback() {
  if (!audioBuffer || !audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();

  stopPlayback();
  sourceNode = audioCtx.createBufferSource();
  sourceNode.buffer = audioBuffer;
  sourceNode.connect(analyser);
  analyser.connect(audioCtx.destination);

  const offset = Math.max(0, Math.min(pauseOffset, audioBuffer.duration));
  playStartCtxTime = audioCtx.currentTime - offset;
  sourceNode.start(0, offset);
  isPlaying = true;
  playIcon.textContent = '⏸';

  sourceNode.onended = () => {
    if (isPlaying && getPlaybackTime() >= audioBuffer.duration - 0.05) {
      isPlaying = false;
      pauseOffset = 0;
      playIcon.textContent = '▶';
    }
  };
}

function stopPlayback() {
  if (sourceNode) {
    try {
      sourceNode.onended = null;
      sourceNode.stop();
      sourceNode.disconnect();
    } catch {
      // ignore
    }
    sourceNode = null;
  }
  isPlaying = false;
  playIcon.textContent = '▶';
}

function togglePlayPause() {
  if (!audioBuffer) return;
  if (isPlaying) {
    pauseOffset = getPlaybackTime();
    stopPlayback();
  } else {
    startPlayback();
  }
}

function seekTo(seconds) {
  pauseOffset = Math.max(0, Math.min(seconds, audioBuffer.duration));
  if (isPlaying) {
    startPlayback();
  } else {
    timeCurrent.textContent = formatTime(pauseOffset);
    seekSlider.value = String(Math.round((pauseOffset / audioBuffer.duration) * 1000));
  }
}

function getPlaybackTime() {
  if (!audioBuffer) return 0;
  if (!isPlaying) return pauseOffset;
  return Math.min(audioBuffer.duration, Math.max(0, audioCtx.currentTime - playStartCtxTime));
}

function renderLoop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  let currentTime = now / 1000;
  let duration = 0;

  if (isLiveMode && analyser) {
    analyser.getByteFrequencyData(freqBytes);
    analyser.getByteTimeDomainData(timeBytes);
    const sensitivity = Number(reactivitySlider.value) / 100;
    updateAudioFeatures(freqBytes, timeBytes, audioCtx.sampleRate, audioFeatureState, dt, sensitivity);
  } else if (audioBuffer) {
    duration = audioBuffer.duration;
    currentTime = getPlaybackTime();

    if (isPlaying && analyser) {
      analyser.getByteFrequencyData(freqBytes);
      analyser.getByteTimeDomainData(timeBytes);
      const sensitivity = Number(reactivitySlider.value) / 100;
      updateAudioFeatures(freqBytes, timeBytes, audioCtx.sampleRate, audioFeatureState, dt, sensitivity);

      timeCurrent.textContent = formatTime(currentTime);
      seekSlider.value = String(Math.round((currentTime / duration) * 1000));
    } else {
      freqBytes.fill(0);
      timeBytes.fill(128);
      updateAudioFeatures(freqBytes, timeBytes, 48000, audioFeatureState, dt, 1.0);
    }
  } else {
    audioFeatureState.energy = 0.14 + Math.sin(currentTime * 1.2) * 0.05;
    audioFeatureState.bass = 0.16 + Math.sin(currentTime * 1.7) * 0.06;
    audioFeatureState.mid = 0.12 + Math.cos(currentTime * 1.3) * 0.04;
    for (let i = 0; i < 64; i++) {
      audioFeatureState.bands[i] = 0.12 + 0.08 * Math.sin(currentTime * 2 + i * 0.25);
    }
  }

  // Live Auto-Evolve Scenes
  const evolveMode = evolveSelect.value;
  if ((isPlaying || isLiveMode) && evolveMode !== 'off') {
    const interval = evolveMode === '8s' ? 8 : evolveMode === '16s' ? 16 : 6;
    const shouldEvolve =
      evolveMode === 'drop'
        ? audioFeatureState.beat > 0.88 && currentTime - lastLiveEvolveTime >= interval
        : currentTime - lastLiveEvolveTime >= interval;
    if (shouldEvolve && currentTime > 0.5) {
      lastLiveEvolveTime = currentTime;
      const locks = getLocks();
      visualConfig = generateRandomConfig({
        forceEngine: locks.engine ? visualConfig.engineId : undefined,
        forceLayout: locks.layout ? visualConfig.overlayLayout : undefined,
        forcePalette: locks.palette ? visualConfig.palette : undefined,
      });
      syncConfigToUI();
    }
  }

  const metaPayload = {
    songTitle: songTitleInput.value,
    artistTitle: artistTitleInput.value,
    albumArtScale: Number(artSizeSlider.value) / 100,
    fontFamily: activeFontFamily,
    lyrics: parsedLyrics,
    overlayOffsetX,
    overlayOffsetY,
    socialAccounts,
    socialPosition: socialPosSelect.value,
    titleBounce: titleBounceChk.checked,
    gradientText: gradientTextChk.checked,
    spectrumStyle: spectrumSelect.value,
  };
  const fxPayload = getFXSettings();
  const bgPayload = bgMediaEl
    ? {
        el: bgMediaEl,
        dim: Number(bgDimSlider.value) / 100,
        blur: Number(bgBlurSlider.value),
      }
    : null;

  renderVisualizerFrame({
    ctx,
    width: canvas.width,
    height: canvas.height,
    time: currentTime,
    duration,
    audio: audioFeatureState,
    config: visualConfig,
    metadata: metaPayload,
    albumArtImg,
    fx: fxPayload,
    bgMedia: bgPayload,
  });

  if (syncChannel) {
    syncChannel.postMessage({
      width: canvas.width,
      height: canvas.height,
      time: currentTime,
      duration,
      seed: visualConfig.seed,
      engineId: visualConfig.engineId,
      overlayLayout: visualConfig.overlayLayout,
      audio: {
        subBass: audioFeatureState.subBass,
        bass: audioFeatureState.bass,
        lowMid: audioFeatureState.lowMid,
        mid: audioFeatureState.mid,
        high: audioFeatureState.high,
        energy: audioFeatureState.energy,
        beat: audioFeatureState.beat,
        bands: Array.from(audioFeatureState.bands),
        waveform: Array.from(audioFeatureState.waveform),
      },
      metadata: { ...metaPayload, lyrics: parsedLyrics },
      fx: fxPayload,
    });
  }

  requestAnimationFrame(renderLoop);
}

function renderOutputOnlyLoop() {
  if (remoteFrameState) {
    const cfg = generateRandomConfig({
      seed: remoteFrameState.seed,
      forceEngine: remoteFrameState.engineId,
      forceLayout: remoteFrameState.overlayLayout,
    });
    renderVisualizerFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      time: remoteFrameState.time,
      duration: remoteFrameState.duration,
      audio: remoteFrameState.audio,
      config: cfg,
      metadata: remoteFrameState.metadata,
      albumArtImg: null,
      fx: remoteFrameState.fx,
    });
  }
  requestAnimationFrame(renderOutputOnlyLoop);
}

async function startExport() {
  if (!audioBuffer || exportAbortController) return false;

  if (isPlaying) togglePlayPause();

  exportAbortController = new AbortController();
  exportBtn.disabled = true;
  playPauseBtn.disabled = true;
  randomizeBtn.disabled = true;
  exportProgressBar.classList.remove('hidden');
  exportProgressFill.style.width = '0%';
  exportPercentText.textContent = '0%';
  exportStatusText.textContent = I18N[lang].exporting;

  const [wStr, hStr] = (resSelect.value || '1920x1080').split('x');
  const width = Number(wStr) || 1920;
  const height = Number(hStr) || 1080;
  const fps = Number(fpsSelect.value) || 60;

  const clipVal = clipSelect.value;
  const startSec = clipVal === 'full' ? 0 : getPlaybackTime();
  const endSec = clipVal === 'full' ? null : startSec + Number(clipVal);

  const safeSong = (songTitleInput.value || 'Visualizer').replace(/[\\/:*?"<>|]/g, '').trim();
  const safeArtist = (artistTitleInput.value || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const resTag = `${width}x${height} ${fps}fps`;
  const fileBase = safeArtist ? `${safeArtist} - ${safeSong} [${resTag}]` : `${safeSong} [${resTag}]`;

  try {
    const bitrateMbps = Number(qualitySelect.value) || 20;
    const useMp4 = await isWebCodecsSupported(width, height, fps, bitrateMbps);
    if (exportAbortController.signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
    if (!useMp4 && !getWebMMimeType()) throw new Error(I18N[lang].exportUnsupported);
    exportStatusText.textContent = useMp4 ? I18N[lang].exporting : I18N[lang].exportingWebM;
    const options = {
      audioBuffer,
      config: visualConfig,
      metadata: {
        songTitle: songTitleInput.value,
        artistTitle: artistTitleInput.value,
        albumArtScale: Number(artSizeSlider.value) / 100,
        fontFamily: activeFontFamily,
        lyrics: parsedLyrics,
        overlayOffsetX,
        overlayOffsetY,
        socialAccounts: socialAccounts.map((account) => ({ ...account })),
        socialPosition: socialPosSelect.value,
        titleBounce: titleBounceChk.checked,
        gradientText: gradientTextChk.checked,
        spectrumStyle: spectrumSelect.value,
      },
      albumArtImg,
      width,
      height,
      fps,
      bitrateMbps,
      sensitivity: Number(reactivitySlider.value) / 100,
      fx: getFXSettings(),
      bgMedia: bgMediaEl
        ? {
            el: bgMediaEl,
            dim: Number(bgDimSlider.value) / 100,
            blur: Number(bgBlurSlider.value),
          }
        : null,
      fadeSec: Number(fadeSelect.value) || 0,
      evolveMode: evolveSelect.value,
      locks: getLocks(),
      startSec,
      endSec,
      signal: exportAbortController.signal,
      onProgress: ({ percent, frame, totalFrames, etaSec }) => {
        const pct = Math.min(100, Math.round(percent));
        exportProgressFill.style.width = `${pct}%`;
        exportPercentText.textContent = `${pct}%`;
        if (frame && totalFrames) {
          const etaStr = etaSec > 0 ? ` • ETA ${Math.ceil(etaSec)}s` : '';
          exportStatusText.textContent = `${useMp4 ? I18N[lang].exporting : I18N[lang].exportingWebM} (${frame}/${totalFrames}${etaStr})`;
        }
      },
    };
    const blob = useMp4 ? await exportFullHDVideo(options) : await exportWebMVideo(options);

    triggerDownload(blob, `${fileBase}.${useMp4 ? 'mp4' : 'webm'}`);
    exportStatusText.textContent = useMp4 ? I18N[lang].exportDone : I18N[lang].exportDoneWebM;
    return true;
  } catch (err) {
    if (err.name === 'AbortError') {
      exportStatusText.textContent = I18N[lang].exportCancelled;
    } else {
      console.error(err);
      alert(`${I18N[lang].exportError}: ${err.message}`);
    }
    return false;
  } finally {
    exportAbortController = null;
    exportBtn.disabled = false;
    playPauseBtn.disabled = false;
    randomizeBtn.disabled = false;
    setTimeout(() => {
      if (!exportAbortController) exportProgressBar.classList.add('hidden');
    }, 2500);
  }
}

async function startBatchExport() {
  if (batchFiles.length === 0) return;
  runBatchBtn.disabled = true;
  for (let i = 0; i < batchFiles.length; i++) {
    batchQueueText.textContent = `${I18N[lang].batch} ${i + 1} / ${batchFiles.length}: ${batchFiles[i].name}`;
    await loadAudioFile(batchFiles[i]);
    if (isPlaying) togglePlayPause();
    if (!await startExport()) {
      runBatchBtn.disabled = false;
      return;
    }
  }
  batchQueueText.textContent = `${I18N[lang].batchComplete} (${batchFiles.length} ${I18N[lang].videos})`;
  runBatchBtn.disabled = false;
}

// Presets Persistence
function getSavedPresets() {
  try {
    return JSON.parse(localStorage.getItem('grouvya_viz_presets') || '{}');
  } catch {
    return {};
  }
}

function refreshPresetsDropdown() {
  const presets = getSavedPresets();
  presetSelect.innerHTML = '<option value=""></option>';
  presetSelect.options[0].textContent = I18N[lang].selectPreset;
  for (const name of Object.keys(presets)) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    presetSelect.appendChild(opt);
  }
}

function saveCurrentPreset() {
  const name = presetNameInput.value.trim();
  if (!name) return;
  const presets = getSavedPresets();
  presets[name] = {
    seed: visualConfig.seed,
    engineId: visualConfig.engineId,
    overlayLayout: visualConfig.overlayLayout,
    artSize: artSizeSlider.value,
    reactivity: reactivitySlider.value,
    fxGlow: fxGlowSlider.value,
    fxTrail: fxTrailSlider.value,
    fxGrain: fxGrainSlider.value,
    fontVal: fontSelect.value,
  };
  localStorage.setItem('grouvya_viz_presets', JSON.stringify(presets));
  presetNameInput.value = '';
  refreshPresetsDropdown();
  presetSelect.value = name;
}

function loadPreset(name) {
  const p = getSavedPresets()[name];
  if (!p) return;
  visualConfig = generateRandomConfig({
    seed: p.seed,
    forceEngine: p.engineId,
    forceLayout: p.overlayLayout,
  });
  artSizeSlider.value = p.artSize || '100';
  artSizeValue.textContent = `${artSizeSlider.value}%`;
  reactivitySlider.value = p.reactivity || '150';
  reactivityValue.textContent = `${reactivitySlider.value}%`;
  fxGlowSlider.value = p.fxGlow || '100';
  fxGlowValue.textContent = `${fxGlowSlider.value}%`;
  fxTrailSlider.value = p.fxTrail || '0';
  fxTrailValue.textContent = `${fxTrailSlider.value}%`;
  fxGrainSlider.value = p.fxGrain || '0';
  fxGrainValue.textContent = `${fxGrainSlider.value}%`;
  if (p.fontVal) {
    fontSelect.value = p.fontVal;
    applySelectedFont(p.fontVal);
  }
  syncConfigToUI();
}

function deletePreset(name) {
  const presets = getSavedPresets();
  delete presets[name];
  localStorage.setItem('grouvya_viz_presets', JSON.stringify(presets));
  refreshPresetsDropdown();
}

function loadSavedSocials() {
  try {
    const arr = JSON.parse(localStorage.getItem('grouvya_viz_socials') || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveSocials() {
  localStorage.setItem('grouvya_viz_socials', JSON.stringify(socialAccounts));
}

function addSocialAccount() {
  const handle = socialHandleInput.value.trim();
  if (!handle) return;
  socialAccounts.push({
    platform: socialPlatformSelect.value,
    handle,
  });
  socialHandleInput.value = '';
  saveSocials();
  renderSocialAccountsList();
}

function renderSocialAccountsList() {
  socialAccountsList.innerHTML = '';
  socialAccounts.forEach((acc, idx) => {
    const row = document.createElement('div');
    row.className = 'social-item';

    const label = document.createElement('div');
    label.className = 'social-item-label';
    const badge = document.createElement('span');
    badge.className = 'social-item-badge';
    const platform = getSocialPlatform(acc.platform);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    iconPath.setAttribute('d', platform.path);
    icon.appendChild(iconPath);
    badge.appendChild(icon);
    badge.appendChild(document.createTextNode(platform.name === 'Link' ? I18N[lang].linkName : platform.name));
    const text = document.createElement('span');
    text.textContent = acc.handle;
    label.appendChild(badge);
    label.appendChild(text);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-ghost btn-sm';
    del.textContent = '✕';
    del.setAttribute('aria-label', `${I18N[lang].removeAccount}: ${platform.name} ${acc.handle}`);
    del.style.padding = '2px 6px';
    del.addEventListener('click', () => {
      socialAccounts.splice(idx, 1);
      saveSocials();
      renderSocialAccountsList();
    });

    row.appendChild(label);
    row.appendChild(del);
    socialAccountsList.appendChild(row);
  });
}

function exportProjectJson() {
  const project = {
    version: 1,
    seed: visualConfig.seed,
    engineId: visualConfig.engineId,
    overlayLayout: visualConfig.overlayLayout,
    songTitle: songTitleInput.value,
    artistTitle: artistTitleInput.value,
    artSize: artSizeSlider.value,
    reactivity: reactivitySlider.value,
    fxGlow: fxGlowSlider.value,
    fxTrail: fxTrailSlider.value,
    fxGrain: fxGrainSlider.value,
    fxRgb: fxRgbSlider.value,
    titleBounce: titleBounceChk.checked,
    gradientText: gradientTextChk.checked,
    spectrumStyle: spectrumSelect.value,
    fontVal: fontSelect.value,
    lyrics: parsedLyrics,
    socialAccounts,
    socialPosition: socialPosSelect.value,
    customShader: customShaderInput.value,
  };
  const safeSong = (songTitleInput.value || 'project').replace(/[\\/:*?"<>|]/g, '').trim();
  triggerDownload(
    new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
    `${safeSong}.grouvya.json`
  );
}

function importProjectJson(p) {
  if (!p || typeof p !== 'object') return;
  visualConfig = generateRandomConfig({
    seed: typeof p.seed === 'number' ? p.seed : undefined,
    forceEngine: p.engineId,
    forceLayout: p.overlayLayout,
  });
  if (typeof p.songTitle === 'string') songTitleInput.value = p.songTitle;
  if (typeof p.artistTitle === 'string') artistTitleInput.value = p.artistTitle;
  if (p.artSize) { artSizeSlider.value = p.artSize; artSizeValue.textContent = `${p.artSize}%`; }
  if (p.reactivity) { reactivitySlider.value = p.reactivity; reactivityValue.textContent = `${p.reactivity}%`; }
  if (p.fxGlow) { fxGlowSlider.value = p.fxGlow; fxGlowValue.textContent = `${p.fxGlow}%`; }
  if (p.fxTrail) { fxTrailSlider.value = p.fxTrail; fxTrailValue.textContent = `${p.fxTrail}%`; }
  if (p.fxGrain) { fxGrainSlider.value = p.fxGrain; fxGrainValue.textContent = `${p.fxGrain}%`; }
  if (p.fxRgb) { fxRgbSlider.value = p.fxRgb; fxRgbValue.textContent = `${p.fxRgb}%`; }
  if (typeof p.titleBounce === 'boolean') titleBounceChk.checked = p.titleBounce;
  if (typeof p.gradientText === 'boolean') gradientTextChk.checked = p.gradientText;
  if (Array.isArray(p.lyrics)) {
    parsedLyrics = p.lyrics;
    updateLyricsCount();
  }
  if (Array.isArray(p.socialAccounts)) {
    socialAccounts = p.socialAccounts;
    saveSocials();
    renderSocialAccountsList();
  }
  if (p.socialPosition) socialPosSelect.value = p.socialPosition;
  if (typeof p.customShader === 'string') {
    customShaderInput.value = p.customShader;
    if (p.engineId === 'shader-custom') {
      sharedShaderRenderer.setCustomFragmentShader(p.customShader);
    }
  }
  if (p.fontVal) {
    fontSelect.value = p.fontVal;
    applySelectedFont(p.fontVal);
  }
  pushHistory(visualConfig);
  syncConfigToUI();
}

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

init();
