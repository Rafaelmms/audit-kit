import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { manifestPathFor } from '../bin/lib/engine.mjs';
import { createReportServer, resolveReportTarget } from '../bin/lib/serve.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'bin', 'audit-kit.mjs');

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `audit-kit-${prefix}-`));
}

function runCli(args, { env = {}, input = undefined, cwd = ROOT } = {}) {
  const mergedEnv = { ...process.env, NO_COLOR: '1', AUDIT_KIT_NO_UPDATE_CHECK: '1', ...env };
  for (const [k, v] of Object.entries(mergedEnv)) {
    if (v === undefined) delete mergedEnv[k];
  }
  const res = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    input,
    encoding: 'utf8',
    env: mergedEnv,
  });
  return res;
}

function runCliAsync(args, { env = {}, cwd = ROOT } = {}) {
  const mergedEnv = { ...process.env, NO_COLOR: '1', AUDIT_KIT_NO_UPDATE_CHECK: '1', ...env };
  for (const [k, v] of Object.entries(mergedEnv)) {
    if (v === undefined) delete mergedEnv[k];
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], { cwd, env: mergedEnv });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}


test('list: exibe os 13 itens do catálogo e respeita TrueColor (#D4F53C) e NO_COLOR', () => {
  const plain = runCli(['list']);
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /full-project-audit/);
  assert.match(plain.stdout, /openspec-bundle/);
  assert.match(plain.stdout, /personas/);
  assert.doesNotMatch(plain.stdout, /\x1b\[/);

  const colored = runCli(['list'], { env: { NO_COLOR: undefined, FORCE_COLOR: '3' } });
  assert.equal(colored.status, 0, colored.stderr);
  assert.ok(colored.stdout.includes('\x1b[38;2;212;245;60m') || colored.stdout.includes('\x1b[1;38;2;212;245;60m'), 'esperava ANSI TrueColor limão #D4F53C');

  const jsonRes = runCli(['list', '--json']);
  assert.equal(jsonRes.status, 0);
  const parsed = JSON.parse(jsonRes.stdout);
  assert.equal(parsed.items.length, 13);
});

test('install global (--yes): detecta harnesses, copia 11 skills + 7 personas, roda self-test e é idempotente', () => {
  const fakeHome = mkTmp('global-home');
  try {
    fs.mkdirSync(path.join(fakeHome, '.codex'), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, '.agents'), { recursive: true });

    const r1 = runCli(['install', '--scope', 'global', '--yes'], {
      env: { AUDIT_KIT_HOME: fakeHome },
    });
    assert.equal(r1.status, 0, `${r1.stdout}\n${r1.stderr}`);
    assert.match(r1.stdout, /PASS ✓/);
    assert.ok(fs.existsSync(path.join(fakeHome, '.codex', 'skills', 'full-project-audit', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeHome, '.agents', 'skills', 'security-audit', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(fakeHome, '.claude', 'skills')), 'claude não existia, não deve ser criado no global');
    assert.ok(fs.existsSync(path.join(fakeHome, '.agents', 'personas', 'maestro.md')));
    assert.ok(fs.existsSync(path.join(fakeHome, '.agents', 'modelos-personas.md')));
    assert.ok(fs.existsSync(path.join(fakeHome, '.agents', '.audit-kit-manifest.json')));

    // Idempotency + preserving custom modelos-personas.md
    const modelsFile = path.join(fakeHome, '.agents', 'modelos-personas.md');
    fs.appendFileSync(modelsFile, '\n<!-- custom-user-note -->\n');

    const r2 = runCli(['install', '--scope', 'global', '--yes', '--skip-selftest'], {
      env: { AUDIT_KIT_HOME: fakeHome },
    });
    assert.equal(r2.status, 0, r2.stderr);
    assert.match(r2.stdout, /0 created · 0 updated/);
    assert.match(r2.stdout, /1 preserved/);
    assert.match(fs.readFileSync(modelsFile, 'utf8'), /custom-user-note/);

    // Doctor passes
    const doc = runCli(['doctor', '--scope', 'global', '--json'], {
      env: { AUDIT_KIT_HOME: fakeHome },
    });
    assert.equal(doc.status, 0, doc.stdout);
    const docJson = JSON.parse(doc.stdout);
    assert.equal(docJson.ok, true);
    assert.equal(docJson.selfTest.ok, true);
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('install global em máquina totalmente limpa faz fallback para ~/.agents', () => {
  const emptyHome = mkTmp('empty-home');
  try {
    const r = runCli(['install', '--scope', 'global', '--yes', '--skip-selftest'], {
      env: { AUDIT_KIT_HOME: emptyHome },
    });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.ok(fs.existsSync(path.join(emptyHome, '.agents', 'skills', 'full-project-audit', 'SKILL.md')));
  } finally {
    fs.rmSync(emptyHome, { recursive: true, force: true });
  }
});

test('install project + --with-openspec: instala skills, 13 openspec*, init, AGENTS.md preservando conteúdo, doctor e uninstall limpo', () => {
  const fakeHome = mkTmp('proj-home');
  const fakeProj = mkTmp('proj-repo');
  try {
    // Seed existing user AGENTS.md and a custom unrelated skill
    fs.writeFileSync(path.join(fakeProj, 'AGENTS.md'), '# Meu Projeto\n\nRegras próprias do time.\n', 'utf8');
    fs.mkdirSync(path.join(fakeProj, '.agents', 'skills', 'my-custom-skill'), { recursive: true });
    fs.writeFileSync(path.join(fakeProj, '.agents', 'skills', 'my-custom-skill', 'SKILL.md'), '# Custom\n', 'utf8');

    const r = runCli(
      ['install', '--scope', 'project', '--project', fakeProj, '--with-openspec', '--yes'],
      { env: { AUDIT_KIT_HOME: fakeHome } }
    );
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /13 skills openspec\*/);
    assert.match(r.stdout, /PASS ✓/);

    // Verify skills in .agents and .claude
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'full-project-audit', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.claude', 'skills', 'full-project-audit', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'openspec-propose', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.claude', 'skills', 'openspec-propose', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'personas', 'maestro.md')));

    // Verify OpenSpec structure + AGENTS.md merge
    assert.ok(fs.existsSync(path.join(fakeProj, 'openspec', 'config.yaml')));
    assert.ok(fs.existsSync(path.join(fakeProj, 'openspec', 'specs')));
    assert.ok(fs.existsSync(path.join(fakeProj, 'openspec', 'changes')));
    const agentsMd = fs.readFileSync(path.join(fakeProj, 'AGENTS.md'), 'utf8');
    assert.match(agentsMd, /# Meu Projeto/);
    assert.match(agentsMd, /<!-- audit-kit:openspec:start -->/);
    assert.match(agentsMd, /<!-- audit-kit:openspec:end -->/);

    // Doctor passes
    const docOk = runCli(['doctor', '--scope', 'project', '--project', fakeProj], {
      env: { AUDIT_KIT_HOME: fakeHome },
    });
    assert.equal(docOk.status, 0, docOk.stdout);

    // Corrupt a required skill -> doctor must fail
    fs.unlinkSync(path.join(fakeProj, '.claude', 'skills', 'security-audit', 'SKILL.md'));
    const docFail = runCli(['doctor', '--scope', 'project', '--project', fakeProj], {
      env: { AUDIT_KIT_HOME: fakeHome },
    });
    assert.equal(docFail.status, 1);
    assert.match(docFail.stdout, /Skill ausente ou incompleta/);

    // Uninstall cleans ONLY managed artifacts, preserves custom skill, custom AGENTS.md text, and openspec/
    const un = runCli(['uninstall', '--scope', 'project', '--project', fakeProj, '--yes'], {
      env: { AUDIT_KIT_HOME: fakeHome },
    });
    assert.equal(un.status, 0, `${un.stdout}\n${un.stderr}`);
    assert.ok(!fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'full-project-audit')));
    assert.ok(!fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'openspec-propose')));
    assert.ok(!fs.existsSync(path.join(fakeProj, '.agents', '.audit-kit-manifest.json')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'my-custom-skill', 'SKILL.md')), 'skill customizada do usuário deve ser preservada');
    assert.ok(fs.existsSync(path.join(fakeProj, 'openspec', 'config.yaml')), 'pasta openspec/ do usuário deve ser preservada');

    const agentsAfter = fs.readFileSync(path.join(fakeProj, 'AGENTS.md'), 'utf8');
    assert.match(agentsAfter, /# Meu Projeto/);
    assert.doesNotMatch(agentsAfter, /audit-kit:openspec:start/);
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeProj, { recursive: true, force: true });
  }
});

test('install --with-openspec sem CLI openspec faz fallback para template pt-BR e avisa como instalar', () => {
  const fakeHome = mkTmp('no-opsx-home');
  const fakeProj = mkTmp('no-opsx-proj');
  try {
    const r = runCli(
      ['install', '--scope', 'project', '--project', fakeProj, '--with-openspec', '--yes', '--skip-selftest'],
      { env: { AUDIT_KIT_HOME: fakeHome, AUDIT_KIT_DISABLE_OPENSPEC_CLI: '1' } }
    );
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /npm install -g @fission-ai\/openspec/);
    assert.ok(fs.existsSync(path.join(fakeProj, 'openspec', 'config.yaml')));
    assert.match(fs.readFileSync(path.join(fakeProj, 'openspec', 'config.yaml'), 'utf8'), /Language: pt-BR/);
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeProj, { recursive: true, force: true });
  }
});

test('install seletivo (--skills + --no-personas) instala subconjunto + skill-mãe obrigatória', () => {
  const fakeHome = mkTmp('sel-home');
  const fakeProj = mkTmp('sel-proj');
  try {
    const r = runCli(
      ['install', '--scope', 'project', '--project', fakeProj, '--skills', 'security-audit,tech-debt-audit', '--no-personas', '--yes', '--skip-selftest'],
      { env: { AUDIT_KIT_HOME: fakeHome } }
    );
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'full-project-audit', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'security-audit', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'tech-debt-audit', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'accessibility-engineering')));
    assert.ok(!fs.existsSync(path.join(fakeProj, '.agents', 'personas')));
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeProj, { recursive: true, force: true });
  }
});

test('fluxo interativo via stdin (escopo P + seleção de catálogo + OpenSpec)', () => {
  const fakeHome = mkTmp('tty-home');
  const fakeProj = mkTmp('tty-proj');
  try {
    // Answers: P (project), fakeProj path, "openspec-bundle" (toggle on in catalog)
    const answers = ['P', fakeProj, 'openspec-bundle', ''].join('\n');
    const r = runCli(['install', '--skip-selftest'], {
      env: { AUDIT_KIT_HOME: fakeHome },
      input: answers,
    });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'full-project-audit', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, '.agents', 'skills', 'openspec-propose', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeProj, 'openspec', 'config.yaml')));
    assert.ok(fs.existsSync(path.join(fakeProj, 'AGENTS.md')));
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeProj, { recursive: true, force: true });
  }
});

test('update --check, update --yes e doctor com mock de release no GitHub', async () => {
  const fakeHome = mkTmp('upd-home');
  const fakeProj = mkTmp('upd-proj');
  let mockTag = 'v9.9.9';
  const mockServer = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      tag_name: mockTag,
      name: `${mockTag} — Release de teste`,
      body: '## O que mudou\n- Novo comando update\n- Novo comando serve',
      html_url: `https://github.com/Rafaelmms/audit-kit/releases/tag/${mockTag}`,
      published_at: '2026-12-16T15:00:00Z',
    }));
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const { port } = mockServer.address();
  const mockUrl = `http://127.0.0.1:${port}/latest`;

  try {
    // 1. Install seletivo em project e reescrever manifesto com versao antiga 0.0.1
    const inst = runCli(
      ['install', '--scope', 'project', '--project', fakeProj, '--skills', 'security-audit', '--no-personas', '--yes', '--skip-selftest'],
      { env: { AUDIT_KIT_HOME: fakeHome } },
    );
    assert.equal(inst.status, 0, `${inst.stdout}\n${inst.stderr}`);
    const manifestPath = manifestPathFor('project', { homeDir: fakeHome, projectDir: fakeProj });
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.version = '0.0.1';
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    // 2. update --check --json deve detectar 0.0.1 -> v9.9.9
    const chk = await runCliAsync(['update', '--check', '--scope', 'project', '--project', fakeProj, '--json'], {
      env: { AUDIT_KIT_HOME: fakeHome, AUDIT_KIT_UPDATE_URL: mockUrl },
    });
    assert.equal(chk.status, 0, `${chk.stdout}\n${chk.stderr}`);
    const parsedChk = JSON.parse(chk.stdout);
    assert.equal(parsedChk.updateAvailable, true);
    assert.equal(parsedChk.latest.tag, 'v9.9.9');
    assert.equal(parsedChk.targets[0].currentVersion, '0.0.1');

    // 3. doctor com update check habilitado deve avisar sobre nova versao
    const doc = await runCliAsync(['doctor', '--scope', 'project', '--project', fakeProj, '--json'], {
      env: { AUDIT_KIT_HOME: fakeHome, AUDIT_KIT_NO_UPDATE_CHECK: undefined, AUDIT_KIT_UPDATE_URL: mockUrl },
    });
    assert.equal(doc.status, 0, `${doc.stdout}\n${doc.stderr}`);
    const parsedDoc = JSON.parse(doc.stdout);
    assert.equal(parsedDoc.update.updateAvailable, true);
    assert.ok(parsedDoc.warnings.some((w) => w.includes('v9.9.9')));

    // 4. update --yes executa re-instalacao preservando skills e --no-personas via AUDIT_KIT_UPDATE_BIN
    const upd = await runCliAsync(['update', '--scope', 'project', '--project', fakeProj, '--yes', '--skip-selftest'], {
      env: { AUDIT_KIT_HOME: fakeHome, AUDIT_KIT_UPDATE_URL: mockUrl, AUDIT_KIT_UPDATE_BIN: CLI },
    });
    assert.equal(upd.status, 0, `${upd.stdout}\n${upd.stderr}`);
    const afterManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.notEqual(afterManifest.version, '0.0.1');
    assert.deepEqual(afterManifest.skills.sort(), ['full-project-audit', 'security-audit']);
    assert.equal(afterManifest.personas, null);

    // 5. Quando release == versao atual, update --check reporta atualizado
    mockTag = `v${afterManifest.version}`;
    const chk2 = await runCliAsync(['update', '--check', '--scope', 'project', '--project', fakeProj, '--json'], {
      env: { AUDIT_KIT_HOME: fakeHome, AUDIT_KIT_UPDATE_URL: mockUrl },
    });
    assert.equal(chk2.status, 0, chk2.stderr);
    assert.equal(JSON.parse(chk2.stdout).updateAvailable, false);
  } finally {
    await new Promise((resolve) => mockServer.close(() => resolve()));
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeProj, { recursive: true, force: true });
  }
});

test('serve: sobe audit/latest/report.html em 127.0.0.1, redireciona / e bloqueia path traversal', async () => {
  const fakeProj = mkTmp('serve-proj');
  const latestDir = path.join(fakeProj, 'audit', 'latest');
  fs.mkdirSync(latestDir, { recursive: true });
  fs.writeFileSync(path.join(latestDir, 'report.html'), '<!doctype html><h1>Audit OK</h1>');
  fs.writeFileSync(path.join(latestDir, '.hidden'), 'secret');
  fs.writeFileSync(path.join(fakeProj, 'outside.txt'), 'nope');

  const target = resolveReportTarget({ projectDir: fakeProj });
  assert.equal(target.entryFile, 'report.html');
  assert.equal(target.rootDir, latestDir);

  const srv = await createReportServer({ rootDir: target.rootDir, entryFile: target.entryFile, host: '127.0.0.1', port: 0, strictPort: false });
  try {
    assert.match(srv.url, /^http:\/\/127\.0\.0\.1:\d+\/report\.html$/);

    // GET / -> 302 /report.html
    const rRoot = await fetch(`http://127.0.0.1:${srv.port}/`, { redirect: 'manual' });
    assert.equal(rRoot.status, 302);
    assert.equal(rRoot.headers.get('location'), '/report.html');

    // GET /report.html -> 200 + headers de seguranca
    const rHtml = await fetch(srv.url);
    assert.equal(rHtml.status, 200);
    assert.match(rHtml.headers.get('content-type') || '', /text\/html/);
    assert.equal(rHtml.headers.get('cache-control'), 'no-store');
    assert.equal(rHtml.headers.get('x-content-type-options'), 'nosniff');
    assert.match(await rHtml.text(), /Audit OK/);

    // Bloqueio de arquivo oculto e path traversal
    const rHidden = await fetch(`http://127.0.0.1:${srv.port}/.hidden`);
    assert.equal(rHidden.status, 403);
    const travStatus = await new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: srv.port, path: '/%2e%2e/%2e%2e/outside.txt' }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(travStatus, 403);
  } finally {
    await srv.close();
    fs.rmSync(fakeProj, { recursive: true, force: true });
  }
});

test('serve: retorna erro orientativo quando audit/latest/report.html nao existe', () => {
  const emptyProj = mkTmp('serve-empty');
  try {
    const r = runCli(['serve', '--project', emptyProj]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Relatório não encontrado|full-project-audit/);
  } finally {
    fs.rmSync(emptyProj, { recursive: true, force: true });
  }
});

test('rebuild: regera audit/latest/report.html com o template atual e falha se nao houver dataset', () => {
  const fakeProj = mkTmp('rebuild-proj');
  const emptyProj = mkTmp('rebuild-empty');
  try {
    const demo = path.join(ROOT, 'core', 'skills', 'full-project-audit', 'tests', 'fixtures', 'demo-audit.json');
    const latestDir = path.join(fakeProj, 'audit', 'latest');
    fs.mkdirSync(latestDir, { recursive: true });
    fs.copyFileSync(demo, path.join(latestDir, 'audit-data.json'));
    fs.writeFileSync(path.join(latestDir, 'report.html'), '<!-- old report -->');

    const r = runCli(['rebuild', '--project', fakeProj, '--json']);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    const parsed = JSON.parse(r.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.rebuilt, true);
    assert.ok(parsed.bytes > 100000);
    const html = fs.readFileSync(path.join(latestDir, 'report.html'), 'utf8');
    assert.ok(html.includes('ai-review-drawer'));
    assert.ok(html.includes('M20 13c0 5-3.5'));

    const missing = runCli(['rebuild', '--project', emptyProj]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /Dataset não encontrado|full-project-audit/);
  } finally {
    fs.rmSync(fakeProj, { recursive: true, force: true });
    fs.rmSync(emptyProj, { recursive: true, force: true });
  }
});

test('update --yes: regera automaticamente audit/latest/report.html quando audit-data.json existe (e respeita --no-rebuild)', async () => {
  const fakeHome = mkTmp('upd-rb-home');
  const fakeProj = mkTmp('upd-rb-proj');
  const mockServer = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      tag_name: 'v9.9.9',
      name: 'v9.9.9',
      body: '- Novo template',
      html_url: 'https://github.com/Rafaelmms/audit-kit/releases/tag/v9.9.9',
    }));
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const { port } = mockServer.address();
  const mockUrl = `http://127.0.0.1:${port}/latest`;

  try {
    const inst = runCli(
      ['install', '--scope', 'project', '--project', fakeProj, '--skills', 'security-audit', '--no-personas', '--yes', '--skip-selftest'],
      { env: { AUDIT_KIT_HOME: fakeHome } },
    );
    assert.equal(inst.status, 0, inst.stderr);

    const demo = path.join(ROOT, 'core', 'skills', 'full-project-audit', 'tests', 'fixtures', 'demo-audit.json');
    const latestDir = path.join(fakeProj, 'audit', 'latest');
    fs.mkdirSync(latestDir, { recursive: true });
    fs.copyFileSync(demo, path.join(latestDir, 'audit-data.json'));
    fs.writeFileSync(path.join(latestDir, 'report.html'), '<!-- stale-html -->');

    const mp = manifestPathFor('project', { homeDir: fakeHome, projectDir: fakeProj });
    const setOld = () => {
      const m = JSON.parse(fs.readFileSync(mp, 'utf8'));
      m.version = '0.0.1';
      fs.writeFileSync(mp, JSON.stringify(m, null, 2));
    };

    // 1. Com --no-rebuild nao toca em report.html
    setOld();
    const rNoRb = await runCliAsync(
      ['update', '--scope', 'project', '--project', fakeProj, '--yes', '--skip-selftest', '--no-rebuild'],
      { env: { AUDIT_KIT_HOME: fakeHome, AUDIT_KIT_UPDATE_URL: mockUrl, AUDIT_KIT_UPDATE_BIN: CLI } },
    );
    assert.equal(rNoRb.status, 0, `${rNoRb.stdout}\n${rNoRb.stderr}`);
    assert.equal(fs.readFileSync(path.join(latestDir, 'report.html'), 'utf8'), '<!-- stale-html -->');

    // 2. Padrao (sem --no-rebuild) regera report.html automaticamente
    setOld();
    const rAuto = await runCliAsync(
      ['update', '--scope', 'project', '--project', fakeProj, '--yes', '--skip-selftest'],
      { env: { AUDIT_KIT_HOME: fakeHome, AUDIT_KIT_UPDATE_URL: mockUrl, AUDIT_KIT_UPDATE_BIN: CLI } },
    );
    assert.equal(rAuto.status, 0, `${rAuto.stdout}\n${rAuto.stderr}`);
    const freshHtml = fs.readFileSync(path.join(latestDir, 'report.html'), 'utf8');
    assert.notEqual(freshHtml, '<!-- stale-html -->');
    assert.ok(freshHtml.includes('ai-review-drawer'));
  } finally {
    await new Promise((resolve) => mockServer.close(() => resolve()));
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeProj, { recursive: true, force: true });
  }
});
