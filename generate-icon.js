/**
 * Regenerate the desktop, web and Microsoft Store icons from the logo source.
 * Run with: node generate-icon.js
 */
const fs = require('fs');
const path = require('path');

if (!process.versions.electron) {
  const { spawnSync } = require('child_process');
  const result = spawnSync(require('electron'), [__filename, '--render'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

const { app, nativeImage } = require('electron');
const zlib = require('zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([header, name, data, crc]);
}

function makeWideImage(image, width, height) {
  const size = height;
  const pixels = image.resize({ width: size, height: size, quality: 'best' }).toBitmap();
  const raw = Buffer.alloc(height * (1 + width * 4));
  const left = Math.floor((width - size) / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const out = y * (1 + width * 4) + 1 + x * 4;
      if (x >= left && x < left + size) {
        const i = (y * size + x - left) * 4;
        raw[out] = pixels[i + 2];
        raw[out + 1] = pixels[i + 1];
        raw[out + 2] = pixels[i];
        raw[out + 3] = pixels[i + 3];
      } else {
        raw[out] = 11;
        raw[out + 1] = 14;
        raw[out + 2] = 20;
        raw[out + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeIco(image) {
  const sizes = [16, 32, 48, 64, 128, 256];
  const images = sizes.map((size) => image.resize({ width: size, height: size, quality: 'best' }).toPNG());
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  images.forEach((png, i) => {
    const entry = 6 + i * 16;
    header[entry] = sizes[i] === 256 ? 0 : sizes[i];
    header[entry + 1] = header[entry];
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images]);
}

app.whenReady().then(() => {
  const source = nativeImage.createFromPath(path.join(__dirname, 'assets', 'app-logo-source.png'));
  if (source.isEmpty()) throw new Error('Logo source is missing or invalid.');
  const { width, height } = source.getSize();
  const side = Math.floor(Math.min(width, height) * 0.875);
  const image = source.crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side });
  const assets = path.join(__dirname, 'assets');
  const squares = [
    ['icon.png', 256], ['StoreLogo.png', 50], ['StoreLogo.scale-200.png', 100],
    ['Square44x44Logo.png', 44], ['Square150x150Logo.png', 150], ['Square310x310Logo.png', 310],
  ];
  for (const [file, size] of squares) {
    fs.writeFileSync(path.join(assets, file), image.resize({ width: size, height: size, quality: 'best' }).toPNG());
  }
  fs.writeFileSync(path.join(assets, 'icon.ico'), makeIco(image));
  fs.writeFileSync(path.join(assets, 'Wide310x150Logo.png'), makeWideImage(image, 310, 150));
  fs.writeFileSync(path.join(assets, 'SplashScreen.png'), makeWideImage(image, 620, 300));
  fs.writeFileSync(path.join(__dirname, 'store-assets', 'AppIcon-1024x1024.png'), image.resize({ width: 1024, height: 1024, quality: 'best' }).toPNG());
  fs.writeFileSync(path.join(__dirname, 'public', 'app-logo.png'), image.resize({ width: 256, height: 256, quality: 'best' }).toPNG());
  console.log('Generated desktop, web and Store icons.');
  app.quit();
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
