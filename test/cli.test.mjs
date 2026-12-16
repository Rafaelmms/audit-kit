import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'bin', 'audit-kit.mjs');

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `audit-kit-${prefix}-`));
}

function runCli(args, { env = {}, input = undefined, cwd = ROOT } = {}) {
  const mergedEnv = { ...process.env, NO_COLOR: '1', ...env };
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
