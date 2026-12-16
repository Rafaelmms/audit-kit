import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export function resolveHomeDir() {
  return process.env.AUDIT_KIT_HOME ? path.resolve(process.env.AUDIT_KIT_HOME) : os.homedir();
}

export function expandHome(p, homeDir = resolveHomeDir()) {
  if (!p) return p;
  if (p === '~') return homeDir;
  if (p.startsWith('~/') || p.startsWith('~\\')) {
    return path.join(homeDir, p.slice(2));
  }
  return p;
}

export function exists(p) {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

export function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export function mkdirp(p, dryRun = false) {
  if (!dryRun) fs.mkdirSync(p, { recursive: true });
}

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function sha256File(p) {
  return sha256Buffer(fs.readFileSync(p));
}

export function listFilesRecursive(rootDir) {
  const results = [];
  function walk(dir, relBase) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (ent.name === '.git' || ent.name === '__pycache__' || ent.name === '.DS_Store') continue;
      if (ent.name.endsWith('.pyc')) continue;
      const full = path.join(dir, ent.name);
      const rel = relBase ? path.join(relBase, ent.name) : ent.name;
      if (ent.isDirectory()) {
        walk(full, rel);
      } else if (ent.isFile()) {
        results.push({ full, rel });
      }
    }
  }
  walk(rootDir, '');
  return results;
}

export function copyFileIdempotent(src, dst, { dryRun = false, preserveExisting = false } = {}) {
  const srcBuf = fs.readFileSync(src);
  const srcHash = sha256Buffer(srcBuf);
  const mode = fs.statSync(src).mode;

  if (exists(dst)) {
    const dstBuf = fs.readFileSync(dst);
    const dstHash = sha256Buffer(dstBuf);
    if (dstHash === srcHash) {
      return { status: 'unchanged', hash: srcHash };
    }
    if (preserveExisting) {
      return { status: 'preserved', hash: dstHash };
    }
    if (!dryRun) {
      mkdirp(path.dirname(dst));
      fs.writeFileSync(dst, srcBuf);
      try { fs.chmodSync(dst, mode); } catch { /* ignore on non-POSIX FS */ }
    }
    return { status: 'updated', hash: srcHash };
  }

  if (!dryRun) {
    mkdirp(path.dirname(dst));
    fs.writeFileSync(dst, srcBuf);
    try { fs.chmodSync(dst, mode); } catch { /* ignore on non-POSIX FS */ }
  }
  return { status: 'created', hash: srcHash };
}

export function copyTreeIdempotent(srcDir, dstDir, { dryRun = false } = {}) {
  const files = listFilesRecursive(srcDir);
  let created = 0;
  let updated = 0;
  let unchanged = 0;

  if (!dryRun) mkdirp(dstDir);

  for (const f of files) {
    const target = path.join(dstDir, f.rel);
    const res = copyFileIdempotent(f.full, target, { dryRun });
    if (res.status === 'created') created++;
    else if (res.status === 'updated') updated++;
    else unchanged++;
  }

  return { created, updated, unchanged, total: files.length };
}

export function upsertMarkedBlock(filePath, startMarker, endMarker, innerContent, { dryRun = false } = {}) {
  const block = `${startMarker}\n${innerContent.trimEnd()}\n${endMarker}\n`;

  if (!exists(filePath)) {
    if (!dryRun) {
      mkdirp(path.dirname(filePath));
      fs.writeFileSync(filePath, block, 'utf8');
    }
    return 'created';
  }

  const current = fs.readFileSync(filePath, 'utf8');
  const startIdx = current.indexOf(startMarker);
  const endIdx = current.indexOf(endMarker);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = current.slice(0, startIdx);
    const after = current.slice(endIdx + endMarker.length).replace(/^\r?\n/, '');
    const next = `${before}${block}${after}`;
    if (next === current) return 'unchanged';
    if (!dryRun) fs.writeFileSync(filePath, next, 'utf8');
    return 'updated';
  }

  const sep = current.endsWith('\n\n') ? '' : current.endsWith('\n') ? '\n' : '\n\n';
  const next = `${current}${sep}${block}`;
  if (!dryRun) fs.writeFileSync(filePath, next, 'utf8');
  return 'updated';
}

export function removeMarkedBlock(filePath, startMarker, endMarker, { dryRun = false } = {}) {
  if (!exists(filePath)) return 'not-found';
  const current = fs.readFileSync(filePath, 'utf8');
  const startIdx = current.indexOf(startMarker);
  const endIdx = current.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return 'not-found';

  const before = current.slice(0, startIdx).replace(/\n+$/, '');
  const after = current.slice(endIdx + endMarker.length).replace(/^\r?\n+/, '');
  const remaining = [before, after].filter(Boolean).join('\n\n');

  if (!remaining.trim()) {
    if (!dryRun) fs.unlinkSync(filePath);
    return 'removed-file';
  }
  if (!dryRun) fs.writeFileSync(filePath, `${remaining}\n`, 'utf8');
  return 'removed-block';
}

export function writeJsonAtomic(filePath, data, { dryRun = false } = {}) {
  const payload = JSON.stringify(data, null, 2) + '\n';
  if (dryRun) return;
  mkdirp(path.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, payload, 'utf8');
  fs.renameSync(tmp, filePath);
}

export function readJsonIfExists(filePath) {
  if (!exists(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}
