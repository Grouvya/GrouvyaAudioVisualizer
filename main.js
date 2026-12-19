const { app, BrowserWindow, shell, session, desktopCapturer } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const HOST = '127.0.0.1';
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
  if (process.platform === 'win32') {
    const winFonts = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts');
    if (fs.existsSync(winFonts)) dirs.push(winFonts);
    if (process.env.LOCALAPPDATA) {
      const userFonts = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts');
      if (fs.existsSync(userFonts)) dirs.push(userFonts);
    }
  } else {
    const candidates = [
      '/usr/share/fonts',
      '/usr/local/share/fonts',
      path.join(process.env.HOME || '', '.local', 'share', 'fonts'),
      path.join(process.env.HOME || '', '.fonts'),
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) dirs.push(c);
    }
  }
  return dirs;
}

function listSystemFonts() {
  const seen = new Set();
  const fonts = [];
  const walk = (dir, depth = 0) => {
    if (depth > 3) return;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, depth + 1);
        } else {
          const ext = path.extname(entry.name).toLowerCase();
          if ((ext === '.ttf' || ext === '.otf') && !seen.has(entry.name.toLowerCase())) {
            seen.add(entry.name.toLowerCase());
            fonts.push({
              file: entry.name,
              fullPath: full,
              label: entry.name.replace(/\.(ttf|otf)$/i, '').replace(/[_-]+/g, ' '),
            });
          }
        }
      }
    } catch {
      // ignore unreadable dirs
    }
  };
  for (const dir of getSystemFontDirs()) walk(dir);
  return fonts.sort((a, b) => a.label.localeCompare(b.label));
}

let localServer = null;
let mainWindow = null;

function startLocalServer() {
  return new Promise((resolve, reject) => {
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
        const match = listSystemFonts().find((f) => f.file === safeName);
        const foundPath = match ? match.fullPath : null;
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

      const safeRel = path
        .normalize(urlPath === '/' ? 'index.html' : urlPath)
        .replace(/^(\.\.[/\\])+/, '');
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

    server.on('error', reject);
    // Port 0 picks a free ephemeral port on 127.0.0.1
    server.listen(0, HOST, () => {
      localServer = server;
      resolve(server.address().port);
    });
  });
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    minWidth: 1020,
    minHeight: 700,
    backgroundColor: '#0B0E14',
    title: 'Grouvya! Audio Visualizer — Full HD AI Studio',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.hostname === HOST && parsed.searchParams.get('output') === '1') {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 1280,
            height: 720,
            backgroundColor: '#000000',
            autoHideMenuBar: true,
            title: 'Grouvya! Visualizer — Clean Broadcast Output',
          },
        };
      }
      if (parsed.protocol === 'https:' && ['www.revolut.me', 'grouvya.site'].includes(parsed.hostname)) {
        shell.openExternal(url);
      }
    } catch {
      // ignore invalid URLs
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(`http://${HOST}:${port}/`);
}

app.whenReady().then(async () => {
  // Enable WASAPI desktop/system audio loopback for getDisplayMedia
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      callback({ video: sources[0], audio: 'loopback' });
    } catch {
      callback({});
    }
  });

  const port = await startLocalServer();
  createWindow(port);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(port);
    }
  });
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
