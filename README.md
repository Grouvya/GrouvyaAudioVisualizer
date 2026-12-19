# Grouvya! Audio Visualizer

Create audio-reactive visualizations and videos from music, with customizable
visual engines, artwork, backgrounds, lyrics, and social overlays. The interface
supports English and Georgian.

## Get started

Download a Windows build from [Releases](https://github.com/Grouvya/GrouvyaAudioVisualizer/releases).
The portable executable runs without an installer. The MSIX package must be
signed with a trusted certificate before Windows can install it.

## Develop

Install Node.js and the project dependencies, then run:

```powershell
npm install
npm start
```

Use `npm test` to run the tests and `npm run build` to build Windows executables.
MP4 export depends on supported WebCodecs; a real-time WebM fallback is available.

Website: [grouvya.site](https://grouvya.site)
