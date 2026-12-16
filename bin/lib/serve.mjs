// Servidor HTTP local zero-deps para abrir audit/latest/report.html em 127.0.0.1 com porta livre automática.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { CliError } from './engine.mjs';
import { isDir } from './fs-utils.mjs';

const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_PORT = 8891;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
};

export function resolveReportTarget({ projectDir = process.cwd(), file = null } = {}) {
  if (file) {
    const abs = path.resolve(file);
    if (isDir(abs)) {
      const candidate = path.join(abs, 'report.html');
      if (isFile(candidate)) {
        return { rootDir: abs, entryFile: 'report.html', filePath: candidate };
      }
      throw new CliError(`Nenhum report.html encontrado em "${abs}".`, 1);
    }
    if (isFile(abs)) {
      return { rootDir: path.dirname(abs), entryFile: path.basename(abs), filePath: abs };
    }
    throw new CliError(`Arquivo de relatório não encontrado: "${abs}".`, 1);
  }

  const base = path.resolve(projectDir);
  const candidates = [
    path.join(base, 'audit', 'latest', 'report.html'),
    path.join(base, 'report.html'),
  ];
  for (const c of candidates) {
    if (isFile(c)) {
      return { rootDir: path.dirname(c), entryFile: path.basename(c), filePath: c };
    }
  }
  throw new CliError(
    `Relatório não encontrado em "${candidates[0]}". Rode /full-project-audit primeiro ou passe --file <caminho>.`,
    1,
  );
}

function tryBindPort(host, port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.once('error', (err) => reject(err));
    probe.once('listening', () => {
      const addr = probe.address();
      const chosen = typeof addr === 'object' && addr ? addr.port : port;
      probe.close(() => resolve(chosen));
    });
    probe.listen(port, host);
  });
}

export async function findAvailablePort(host = DEFAULT_HOST, preferredPort = DEFAULT_PORT, strictPort = false) {
  if (strictPort) {
    try {
      return await tryBindPort(host, preferredPort);
    } catch (e) {
      if (e?.code === 'EADDRINUSE') {
        throw new CliError(`A porta ${preferredPort} já está em uso em ${host}. Escolha outra com --port.`, 1);
      }
      throw e;
    }
  }
  for (let p = preferredPort; p <= preferredPort + 30; p++) {
    try {
      return await tryBindPort(host, p);
    } catch (e) {
      if (e?.code !== 'EADDRINUSE') throw e;
    }
  }
  return await tryBindPort(host, 0);
}

export async function createReportServer({
  rootDir,
  entryFile = 'report.html',
  host = DEFAULT_HOST,
  port = DEFAULT_PORT,
  strictPort = false,
}) {
  const safeRoot = path.resolve(rootDir);
  const chosenPort = await findAvailablePort(host, port, strictPort);

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const rawPath = String(req.url || '/').split('?')[0];
    if (/(?:^|\/|\\)(?:\.\.|%2e%2e|%2e\.|\.%2e)(?:\/|\\|$)/i.test(rawPath)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let pathname;
    try {
      const u = new URL(req.url || '/', `http://${host}:${chosenPort}`);
      pathname = decodeURIComponent(u.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    if (pathname === '/' || pathname === '') {
      res.writeHead(302, { Location: `/${entryFile}`, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    const segments = pathname.split('/').filter(Boolean);
    if (segments.some((s) => s === '.' || s === '..' || s.startsWith('.'))) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const resolved = path.resolve(safeRoot, ...segments);
    if (resolved !== safeRoot && !resolved.startsWith(safeRoot + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    if (!isFile(resolved)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const stat = fs.statSync(resolved);
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(resolved);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(chosenPort, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : chosenPort;
  const url = `http://${host}:${actualPort}/${entryFile}`;

  return {
    server,
    host,
    port: actualPort,
    url,
    rootDir: safeRoot,
    entryFile,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

export function openInBrowser(url) {
  try {
    let child;
    if (process.platform === 'win32') {
      child = spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' });
    } else {
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    }
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}
