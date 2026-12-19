const http = require('http');
const fs = require('fs');
const path = require('path');

const HOST = '127.0.0.1';
const BASE_PORT = 3847;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MP4_MUXER_PATH = path.join(__dirname, 'node_modules', 'mp4-muxer', 'build', 'mp4-muxer.mjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function getSystemFontDirs() {
  const dirs = [];
  const winFonts = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts');
  if (fs.existsSync(winFonts)) dirs.push(winFonts);
  if (process.env.LOCALAPPDATA) {
    const userFonts = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts');
    if (fs.existsSync(userFonts)) dirs.push(userFonts);
  }
  return dirs;
}

function listSystemFonts() {
  const seen = new Set();
  const fonts = [];
  for (const dir of getSystemFontDirs()) {
    try {
      for (const file of fs.readdirSync(dir)) {
        const ext = path.extname(file).toLowerCase();
        if ((ext === '.ttf' || ext === '.otf') && !seen.has(file.toLowerCase())) {
          seen.add(file.toLowerCase());
          fonts.push({
            file,
            label: file.replace(/\.(ttf|otf)$/i, '').replace(/[_-]+/g, ' '),
          });
        }
      }
    } catch {
      // ignore
    }
  }
  return fonts.sort((a, b) => a.label.localeCompare(b.label));
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://${HOST}`);
  const urlPath = urlObj.pathname;

  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (urlPath === '/api/system-fonts') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(listSystemFonts()));
    return;
  }

  if (urlPath === '/api/system-font') {
    const rawName = urlObj.searchParams.get('file') || '';
    const safeName = path.basename(rawName);
    if (!safeName || !/\.(ttf|otf)$/i.test(safeName)) {
      res.writeHead(400);
      res.end('Invalid font name');
      return;
    }
    let foundPath = null;
    for (const dir of getSystemFontDirs()) {
      const candidate = path.join(dir, safeName);
      if (fs.existsSync(candidate)) {
        foundPath = candidate;
        break;
      }
    }
    if (!foundPath) {
      res.writeHead(404);
      res.end('Font not found');
      return;
    }
    fs.readFile(foundPath, (err, data) => {
      if (err) {
        res.writeHead(500);
        res.end('Error reading font');
        return;
      }
      const ext = path.extname(safeName).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(data);
    });
    return;
  }

  if (urlPath === '/vendor/mp4-muxer.mjs') {
    fs.readFile(MP4_MUXER_PATH, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(data);
    });
    return;
  }

  const safeRel = path.normalize(urlPath === '/' ? 'index.html' : urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safeRel);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

function startListening(port) {
  server.listen(port, HOST, () => {
    console.log(`Grouvya! Audio Visualizer running at http://${HOST}:${port}`);
  });
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    startListening(err.port + 1 || BASE_PORT + 1);
  } else {
    console.error(err);
    process.exit(1);
  }
});

startListening(BASE_PORT);
