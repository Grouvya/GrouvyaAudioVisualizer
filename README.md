# Grouvya! Audio Visualizer

Turn music into audio-reactive visuals and videos. Grouvya! Audio Visualizer
combines generative animations, customizable artwork and text, synchronized
lyrics, and social overlays in a desktop studio.

![Grouvya! Audio Visualizer displaying a visualization with a synthetic demo track](docs/screenshot.png)

## Features

- **Visuals:** Eight 2D visual engines, four built-in WebGL2 shaders, and a
  custom GLSL shader editor. Randomize a scene or lock its engine, layout, and
  palette while exploring variations.
- **Audio:** Load MP3 or WAV tracks, visualize microphone or system audio, and
  use the waveform to navigate a track. A local audio analyzer can suggest
  visuals based on the track and an optional vibe prompt.
- **Creative controls:** Add album art, a photo or video background, fonts,
  synchronized `.lrc` lyrics, social handles, spectrum styles, and visual effects.
- **Export:** Render 1080p, vertical, square, or 4K video at 30 or 60 fps;
  select a full track or short clip, add fades, save PNG frames, or use batch
  export. MP4 requires compatible H.264/AAC WebCodecs; otherwise the app
  records WebM in real time where supported.
- **Workflow:** Save presets and project settings, open a clean output window,
  and switch between English and Georgian.

## Download for Windows

Get the latest version from [GitHub Releases](https://github.com/Grouvya/GrouvyaAudioVisualizer/releases/latest).

| Download | Use |
| --- | --- |
| Portable EXE | Run the app without installing it. |
| Setup EXE | Install the app on Windows. |
| MSIX | Microsoft Store package; requires signing before Windows can install it. |

The current downloads are **unsigned**, so Windows may display a security warning.
Export availability and performance depend on the device, browser engine, codecs,
and selected resolution.

## Quick start

1. Open the app and drop in an MP3 or WAV file.
2. Choose a visual engine or randomize the scene. Add artwork, lyrics, a
   background, or social handles as desired.
3. Choose the resolution, clip length, frame rate, and quality, then select
   **Export Video**. Use **PNG** to save the current frame.

For live visuals, choose **Mic** or **System** and grant the requested capture
permission. The clean output window can be used as a broadcast view.

## Development

Requirements: a recent Node.js release, npm, and a desktop environment.
Windows packaging requires Windows; MSIX packaging additionally requires the
Windows SDK's `makeappx.exe`.

```powershell
npm ci
npm start
npm test
```

For the local web version, run `npm run web` and open the loopback address
printed in the terminal. To build Windows portable and setup executables:

```powershell
npx electron-builder --win nsis portable --x64 --publish never
```

This writes build artifacts to `dist`. After building, run
`.\build-store-msix.ps1` to package an unsigned MSIX from `dist\win-unpacked`.
The MSIX manifest and package version must match the app version.

## Privacy and credits

The app processes loaded media locally. When a vibe prompt is supplied and a
local Ollama server is available, the app may send the prompt and derived audio
profile to that local server. External website and support links open in your
browser. Social platform icons use paths from [Simple Icons](https://simpleicons.org/);
brand names and marks belong to their respective owners.

Website: [grouvya.site](https://grouvya.site)  
Contact: [hello@grouvya.site](mailto:hello@grouvya.site)
