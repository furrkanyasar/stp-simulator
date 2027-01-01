import http from 'http';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_PORT = 3000;
export const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const DEFAULT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
].join('; ');

const SVG_CSP = "default-src 'none'; sandbox";

function buildSecurityHeaders(isSvg = false) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': isSvg ? SVG_CSP : DEFAULT_CSP,
  };
}

export function isAllowedHost(hostHeader, port = DEFAULT_PORT) {
  if (typeof hostHeader !== 'string' || hostHeader.trim() === '') return false;
  const normalized = hostHeader.trim().toLowerCase();
  const allowed = new Set([
    `localhost:${port}`,
    `127.0.0.1:${port}`,
    `[::1]:${port}`,
    'localhost',
    '127.0.0.1',
    '[::1]',
  ]);
  return allowed.has(normalized);
}

function hasForbiddenPathChars(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || str[i] === '\\' || str[i] === ':') {
      return true;
    }
  }
  return false;
}

/**
 * Validates and resolves a request URL strictly inside `publicDir`.
 * Checks raw pathname BEFORE WHATWG URL normalization so backslashes (`\`) and
 * traversal segments (`..`) are explicitly rejected instead of silently collapsed.
 */
export async function resolveSafeFilePath(rawUrl, publicDir = DEFAULT_PUBLIC_DIR) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0 || rawUrl.length > 2048) {
    return { status: 400, reason: 'Bad Request' };
  }

  // Strip query string / fragment directly from rawUrl before WHATWG URL normalization
  const rawPathname = rawUrl.split(/[?#]/, 1)[0];
  let decodedRawPathname;
  try {
    decodedRawPathname = decodeURIComponent(rawPathname);
  } catch {
    return { status: 400, reason: 'Malformed URL Encoding' };
  }

  // Reject null bytes, backslashes, control characters, and colons (Windows NTFS ADS / drive letters)
  if (hasForbiddenPathChars(rawPathname) || hasForbiddenPathChars(decodedRawPathname)) {
    return { status: 400, reason: 'Invalid Path Characters' };
  }

  // Explicitly reject raw traversal or hidden dot-segments before URL normalization collapses them
  const rawSegmentsBeforeNorm = decodedRawPathname.split('/').filter(Boolean);
  if (rawSegmentsBeforeNorm.some((seg) => seg === '..' || seg === '.' || seg.startsWith('.'))) {
    return { status: 403, reason: 'Forbidden' };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl, 'http://localhost');
  } catch {
    return { status: 400, reason: 'Bad Request' };
  }

  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    return { status: 400, reason: 'Malformed URL Encoding' };
  }

  if (hasForbiddenPathChars(decodedPathname)) {
    return { status: 400, reason: 'Invalid Path Characters' };
  }

  const normalizedPosix = path.posix.normalize(decodedPathname);
  const rawSegments = normalizedPosix.split('/').filter(Boolean);

  // Defense-in-depth dot-segment check post-normalization
  if (rawSegments.some((seg) => seg === '..' || seg === '.' || seg.startsWith('.'))) {
    return { status: 403, reason: 'Forbidden' };
  }

  const isRoot = rawSegments.length === 0;
  const targetSegments = isRoot ? ['index.html'] : rawSegments;
  const hasExtension = !isRoot && path.posix.extname(targetSegments[targetSegments.length - 1]) !== '';

  let realPublicDir;
  try {
    realPublicDir = await fsp.realpath(publicDir);
  } catch {
    return { status: 503, reason: 'Build directory (dist/) not found. Run "npm run build" first.' };
  }

  const candidatePath = path.resolve(realPublicDir, ...targetSegments);
  const rootPrefix = realPublicDir.endsWith(path.sep) ? realPublicDir : realPublicDir + path.sep;
  if (candidatePath !== realPublicDir && !candidatePath.startsWith(rootPrefix)) {
    return { status: 403, reason: 'Forbidden' };
  }

  async function verifyRealFile(filePathToCheck) {
    let realTarget;
    try {
      realTarget = await fsp.realpath(filePathToCheck);
    } catch (err) {
      if (err && err.code === 'ENOENT') return { status: 404, reason: 'Not Found' };
      return { status: 403, reason: 'Forbidden' };
    }

    if (!realTarget.startsWith(rootPrefix)) {
      return { status: 403, reason: 'Forbidden (Symlink Escape)' };
    }

    try {
      const stat = await fsp.stat(realTarget);
      if (!stat.isFile()) {
        return { status: 404, reason: 'Not Found' };
      }
      return { status: 200, filePath: realTarget, size: stat.size };
    } catch {
      return { status: 404, reason: 'Not Found' };
    }
  }

  const primary = await verifyRealFile(candidatePath);
  if (primary.status === 200 || primary.status === 403) {
    return primary;
  }

  // SPA fallback ONLY for extensionless routes (never mask missing .js/.css/.png as 200 HTML)
  if (primary.status === 404 && !hasExtension) {
    const fallbackIndex = path.resolve(realPublicDir, 'index.html');
    const fallback = await verifyRealFile(fallbackIndex);
    if (fallback.status === 200) {
      return fallback;
    }
  }

  return { status: 404, reason: 'Not Found' };
}

function sendTextError(res, status, message, extraHeaders = {}) {
  res.writeHead(status, {
    ...buildSecurityHeaders(false),
    'Content-Type': 'text/plain; charset=utf-8',
    ...extraHeaders,
  });
  res.end(`${status} ${message}`);
}

export function createAppServer({ publicDir = DEFAULT_PUBLIC_DIR, port = DEFAULT_PORT } = {}) {
  const server = http.createServer(async (req, res) => {
    try {
      const effectivePort = server.address()?.port ?? port;
      if (!isAllowedHost(req.headers.host, effectivePort)) {
        sendTextError(res, 421, 'Misdirected Request');
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendTextError(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
        return;
      }

      const resolved = await resolveSafeFilePath(req.url ?? '/', publicDir);
      if (resolved.status !== 200 || !resolved.filePath) {
        sendTextError(res, resolved.status, resolved.reason || 'Error');
        return;
      }

      const ext = path.extname(resolved.filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const isSvg = ext === '.svg';

      res.writeHead(200, {
        ...buildSecurityHeaders(isSvg),
        'Content-Type': contentType,
        'Content-Length': String(resolved.size),
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
      });

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(resolved.filePath);
      stream.on('error', () => {
        if (!res.headersSent) {
          sendTextError(res, 500, 'Internal Server Error');
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        sendTextError(res, 500, 'Internal Server Error');
      } else {
        res.destroy();
      }
    }
  });

  server.headersTimeout = 10_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;

  server.on('clientError', (_err, socket) => {
    if (socket.writable) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    }
  });

  return server;
}

function openBrowser(url) {
  if (process.env.NO_OPEN === '1') return;
  let cmd;
  let args;
  if (process.platform === 'win32') {
    cmd = 'rundll32.exe';
    args = ['url.dll,FileProtocolHandler', url];
  } else if (process.platform === 'darwin') {
    cmd = 'open';
    args = [url];
  } else {
    cmd = 'xdg-open';
    args = [url];
  }

  try {
    const child = spawn(cmd, args, { shell: false, detached: true, stdio: 'ignore' });
    child.on('error', () => {
      // Browser auto-open is optional; ignore missing opener binaries
    });
    child.unref();
  } catch {
    // Ignore spawn errors in headless environments
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const parsedPort = Number(process.env.PORT ?? DEFAULT_PORT);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : DEFAULT_PORT;
  const server = createAppServer({ publicDir: DEFAULT_PUBLIC_DIR, port });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error(`Error: Port ${port} is already in use. Set PORT=<number> to use another port.`);
    } else {
      console.error('Server error:', err?.message || err);
    }
    process.exitCode = 1;
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://localhost:${port}`;
    console.log('\n==================================================');
    console.log('STP Simulator (Secure Static Server — dist/)');
    console.log(`Local Access URL: ${url}`);
    console.log('==================================================\n');
    openBrowser(url);
  });
}
