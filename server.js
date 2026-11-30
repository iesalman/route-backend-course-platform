const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { spawn } = require('node:child_process');

const PORT = Number(process.env.PORT) || 4500;
const COURSE_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PROGRESS_FILE = path.join(__dirname, 'progress.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function readProgress() {
  try {
    if (!fs.existsSync(PROGRESS_FILE)) {
      return { checkedVideos: [], checkedGates: [], notes: {}, dailySeconds: {}, videoPositions: {} };
    }
    const raw = fs.readFileSync(PROGRESS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      checkedVideos: Array.isArray(parsed.checkedVideos) ? parsed.checkedVideos : [],
      checkedGates: Array.isArray(parsed.checkedGates) ? parsed.checkedGates : [],
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      dailySeconds: parsed.dailySeconds && typeof parsed.dailySeconds === 'object' ? parsed.dailySeconds : {},
      videoPositions: parsed.videoPositions && typeof parsed.videoPositions === 'object' ? parsed.videoPositions : {},
    };
  } catch {
    return { checkedVideos: [], checkedGates: [], notes: {}, dailySeconds: {}, videoPositions: {} };
  }
}

function writeProgress(data) {
  const safe = {
    checkedVideos: Array.isArray(data.checkedVideos) ? data.checkedVideos : [],
    checkedGates: Array.isArray(data.checkedGates) ? data.checkedGates : [],
    notes: data.notes && typeof data.notes === 'object' ? data.notes : {},
    dailySeconds: data.dailySeconds && typeof data.dailySeconds === 'object' ? data.dailySeconds : {},
    videoPositions: data.videoPositions && typeof data.videoPositions === 'object' ? data.videoPositions : {},
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(safe, null, 2), 'utf8');
  return safe;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function findVsCodeExecutable() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'),
    path.join(process.env.ProgramFiles || '', 'Microsoft VS Code', 'Code.exe'),
    path.join(process.env['ProgramFiles(x86)'] || '', 'Microsoft VS Code', 'Code.exe'),
  ].filter(Boolean);
  for (const exe of candidates) {
    if (fs.existsSync(exe)) return { cmd: exe, shell: false };
  }
  return { cmd: 'code', shell: true };
}

function launchVsCode(targetPath) {
  const { cmd, shell } = findVsCodeExecutable();
  const child = spawn(cmd, [targetPath], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    shell,
  });
  child.unref();
}

function serveFileWithRange(req, res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendJson(res, 404, { error: 'File not found' });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': total,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function createPlatformServer() {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/api/progress' && req.method === 'GET') {
      sendJson(res, 200, readProgress());
      return;
    }

    if (pathname === '/api/progress' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 2 * 1024 * 1024) {
          req.destroy();
        }
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const saved = writeProgress(parsed);
          sendJson(res, 200, saved);
        } catch {
          sendJson(res, 400, { error: 'Invalid JSON payload' });
        }
      });
      return;
    }

    if (pathname === '/api/open-vscode' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 64 * 1024) {
          req.destroy();
        }
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const rel = typeof parsed.targetPath === 'string' ? parsed.targetPath.trim() : '';
          if (!rel) {
            sendJson(res, 400, { error: 'Missing targetPath' });
            return;
          }
          const resolved = path.resolve(COURSE_ROOT, rel);
          const safePrefix = COURSE_ROOT.endsWith(path.sep) ? COURSE_ROOT : COURSE_ROOT + path.sep;
          if (resolved !== COURSE_ROOT && !resolved.startsWith(safePrefix)) {
            sendJson(res, 403, { error: 'Access denied' });
            return;
          }
          if (!fs.existsSync(resolved)) {
            sendJson(res, 404, { error: 'Target folder or file not found' });
            return;
          }
          if (!parsed.dryRun) {
            launchVsCode(resolved);
          }
          sendJson(res, 200, { ok: true, openedPath: resolved, targetPath: rel });
        } catch {
          sendJson(res, 400, { error: 'Invalid JSON payload' });
        }
      });
      return;
    }

    if (pathname === '/media' && req.method === 'GET') {
      const rel = reqUrl.searchParams.get('path') || '';
      if (!rel) {
        sendJson(res, 400, { error: 'Missing path parameter' });
        return;
      }
      const targetPath = path.resolve(COURSE_ROOT, rel);
      const safePrefix = COURSE_ROOT.endsWith(path.sep) ? COURSE_ROOT : COURSE_ROOT + path.sep;
      if (!targetPath.startsWith(safePrefix)) {
        sendJson(res, 403, { error: 'Access denied' });
        return;
      }
      serveFileWithRange(req, res, targetPath);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    const staticPath = pathname === '/' ? '/index.html' : pathname;
    const resolvedPublic = path.resolve(PUBLIC_DIR, '.' + staticPath);
    const safePublicPrefix = PUBLIC_DIR.endsWith(path.sep) ? PUBLIC_DIR : PUBLIC_DIR + path.sep;
    if (!resolvedPublic.startsWith(safePublicPrefix)) {
      sendJson(res, 403, { error: 'Access denied' });
      return;
    }
    serveFileWithRange(req, res, resolvedPublic);
  });
}

if (require.main === module) {
  const server = createPlatformServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Route Learning Platform running at http://127.0.0.1:${PORT}`);
  });
}

module.exports = { createPlatformServer };
