// Verificação de release no GitHub e atualização idempotente preservando o manifesto local.
// Zero deps (Node >= 18, usa fetch nativo).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { exists, resolveHomeDir } from './fs-utils.mjs';
import { manifestPathFor } from './engine.mjs';

export const REPO_SLUG = 'Rafaelmms/audit-kit';
export const DEFAULT_RELEASE_URL = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;

export function parseSemver(v) {
  const clean = String(v || '').trim().replace(/^v/i, '');
  const [core, pre = ''] = clean.split('-', 2);
  const parts = core.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
  return { major: parts[0], minor: parts[1], patch: parts[2], pre };
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return String(a || '').localeCompare(String(b || ''));
  for (const k of ['major', 'minor', 'patch']) {
    if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
  }
  if (pa.pre === pb.pre) return 0;
  if (!pa.pre) return 1;
  if (!pb.pre) return -1;
  return pa.pre.localeCompare(pb.pre);
}

export async function fetchLatestRelease({ url = null, timeoutMs = 5000 } = {}) {
  const endpoint = url || process.env.AUDIT_KIT_UPDATE_URL || DEFAULT_RELEASE_URL;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      signal: ctrl.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'audit-kit-cli',
      },
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const tag = String(data.tag_name || '').trim();
    const version = tag.replace(/^v/i, '');
    if (!version || !parseSemver(version)) {
      return { ok: false, error: 'tag de release inválida retornada pela API' };
    }
    return {
      ok: true,
      tag: tag.startsWith('v') ? tag : `v${version}`,
      version,
      name: data.name || tag,
      body: typeof data.body === 'string' ? data.body : '',
      htmlUrl: data.html_url || `https://github.com/${REPO_SLUG}/releases/tag/${tag}`,
      publishedAt: data.published_at || null,
    };
  } catch (e) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? `timeout (${timeoutMs}ms)` : String(e?.message || e),
    };
  } finally {
    clearTimeout(timer);
  }
}

export function readInstalledManifests({ scope = 'auto', homeDir = resolveHomeDir(), projectDir = process.cwd() } = {}) {
  const scopes = scope === 'auto' || scope === 'all' ? ['project', 'global'] : [scope];
  const found = [];
  for (const sc of scopes) {
    const mp = manifestPathFor(sc, { homeDir, projectDir });
    if (!exists(mp)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(mp, 'utf8'));
      found.push({ scope: sc, manifestPath: mp, manifest: data });
    } catch {
      found.push({ scope: sc, manifestPath: mp, manifest: null, corrupt: true });
    }
  }
  return found;
}

export function buildInstallArgsFromManifest(manifest, { force = false, dryRun = false, skipSelfTest = false } = {}) {
  const args = ['install', '--scope', manifest.scope || 'global', '--yes'];
  if (manifest.scope === 'project' && manifest.projectDir) {
    args.push('--project', manifest.projectDir);
  }
  if (Array.isArray(manifest.skills) && manifest.skills.length > 0) {
    args.push('--skills', manifest.skills.join(','));
  }
  if (Array.isArray(manifest.harnesses) && manifest.harnesses.length > 0) {
    const ids = manifest.harnesses.map((h) => h.id).filter(Boolean);
    if (ids.length > 0) args.push('--harnesses', ids.join(','));
  }
  if (!manifest.personas) {
    args.push('--no-personas');
  }
  if (manifest.openspec) {
    args.push('--with-openspec');
  } else {
    args.push('--no-openspec');
  }
  if (force) args.push('--force');
  if (dryRun) args.push('--dry-run');
  if (skipSelfTest) args.push('--skip-selftest');
  return args;
}

export function runTagInstall({ tag, installArgs }) {
  const overrideBin = process.env.AUDIT_KIT_UPDATE_BIN;
  if (overrideBin) {
    const res = spawnSync(process.execPath, [overrideBin, ...installArgs], {
      stdio: 'inherit',
      env: process.env,
    });
    return { ok: res.status === 0, status: res.status ?? 1 };
  }
  const pkgRef = `github:${REPO_SLUG}#${tag}`;
  const res = spawnSync('npx', ['--yes', pkgRef, ...installArgs], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  return { ok: res.status === 0, status: res.status ?? 1 };
}

export function summarizeReleaseNotes(body, maxLines = 6) {
  if (!body) return [];
  return body
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('```') && !l.startsWith('npx '))
    .slice(0, maxLines);
}
