import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  copyFileIdempotent,
  copyTreeIdempotent,
  exists,
  expandHome,
  isDir,
  mkdirp,
  readJsonIfExists,
  removeMarkedBlock,
  resolveHomeDir,
  upsertMarkedBlock,
  writeJsonAtomic,
} from './fs-utils.mjs';

export const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const AGENTS_START_MARKER = '<!-- audit-kit:openspec:start -->';
export const AGENTS_END_MARKER = '<!-- audit-kit:openspec:end -->';

export class CliError extends Error {
  constructor(message, exitCode = 1) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
  }
}

export function loadPackageMeta() {
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));
  const catalog = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'catalog.json'), 'utf8'));
  const adapters = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'core', 'adapters', 'harnesses.json'), 'utf8'));
  return { pkg, catalog, adapters };
}

export function manifestPathFor(scope, { homeDir = resolveHomeDir(), projectDir = process.cwd() } = {}) {
  if (scope === 'global') {
    return path.join(homeDir, '.agents', '.audit-kit-manifest.json');
  }
  return path.join(path.resolve(projectDir), '.agents', '.audit-kit-manifest.json');
}

export function resolveHarnessPaths(harness, scope, { homeDir = resolveHomeDir(), projectDir = process.cwd() } = {}) {
  const cfg = harness[scope];
  if (scope === 'global') {
    return {
      id: harness.id,
      label: harness.label,
      detect: expandHome(cfg.detect, homeDir),
      skills: expandHome(cfg.skills, homeDir),
      personas: cfg.personas ? expandHome(cfg.personas, homeDir) : null,
      personasModels: cfg.personas_models ? expandHome(cfg.personas_models, homeDir) : null,
      createDefault: false,
    };
  }
  const root = path.resolve(projectDir);
  return {
    id: harness.id,
    label: harness.label,
    detect: path.join(root, cfg.detect),
    skills: path.join(root, cfg.skills),
    personas: cfg.personas ? path.join(root, cfg.personas) : null,
    personasModels: cfg.personas_models ? path.join(root, cfg.personas_models) : null,
    createDefault: Boolean(cfg.create_default),
  };
}

export function detectHarnesses({ adapters, scope, homeDir = resolveHomeDir(), projectDir = process.cwd(), requestedIds = null }) {
  const allResolved = adapters.harnesses.map((h) => resolveHarnessPaths(h, scope, { homeDir, projectDir }));

  if (requestedIds && requestedIds.length > 0) {
    const validIds = new Set(allResolved.map((h) => h.id));
    for (const id of requestedIds) {
      if (!validIds.has(id)) {
        throw new CliError(`Harness desconhecido: "${id}". Válidos: ${[...validIds].join(', ')}`, 2);
      }
    }
    const wanted = new Set(requestedIds);
    return {
      selected: allResolved.filter((h) => wanted.has(h.id)),
      skipped: allResolved.filter((h) => !wanted.has(h.id)),
      fallbackUsed: false,
    };
  }

  const detected = allResolved.filter((h) => exists(h.detect));
  let selected;
  let fallbackUsed = false;

  if (scope === 'project') {
    const map = new Map();
    for (const h of allResolved) {
      if (h.createDefault || exists(h.detect)) map.set(h.id, h);
    }
    selected = [...map.values()];
  } else {
    if (detected.length > 0) {
      selected = detected;
    } else {
      // Clean machine with no harness directory yet: initialize cross-harness ~/.agents
      const fallback = allResolved.find((h) => h.id === 'agents');
      selected = fallback ? [fallback] : [allResolved[0]];
      fallbackUsed = true;
    }
  }

  const selIds = new Set(selected.map((h) => h.id));
  const skipped = allResolved.filter((h) => !selIds.has(h.id));
  return { selected, skipped, fallbackUsed };
}

export function findPython() {
  const candidates = [
    { bin: 'python3', prefixArgs: [] },
    { bin: 'python', prefixArgs: [] },
    ...(process.platform === 'win32' ? [{ bin: 'py', prefixArgs: ['-3'] }] : []),
  ];
  for (const cand of candidates) {
    const res = spawnSync(cand.bin, [...cand.prefixArgs, '--version'], { encoding: 'utf8' });
    if (res.status === 0) {
      const out = `${res.stdout || ''} ${res.stderr || ''}`.trim();
      if (/Python 3\./i.test(out)) return { bin: cand.bin, prefixArgs: cand.prefixArgs, version: out };
    }
  }
  return null;
}

export function findOpenSpecCli() {
  if (process.env.AUDIT_KIT_DISABLE_OPENSPEC_CLI === '1') return null;
  const res = spawnSync('openspec', ['--version'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (res.status === 0) {
    return { bin: 'openspec', version: (res.stdout || res.stderr || '').trim() };
  }
  return null;
}

export function runSelfTest({ skillDir }) {
  const python = findPython();
  if (!python) {
    return {
      ok: false,
      skipped: false,
      error: 'Python 3 não encontrado no PATH (necessário para generate-report.py / validate-report.py).',
    };
  }

  const genScript = path.join(skillDir, 'scripts', 'generate-report.py');
  const valScript = path.join(skillDir, 'scripts', 'validate-report.py');
  const demoAudit = path.join(skillDir, 'tests', 'fixtures', 'demo-audit.json');
  const demoBoard = path.join(skillDir, 'tests', 'fixtures', 'demo-board.json');

  for (const reqFile of [genScript, valScript, demoAudit, demoBoard]) {
    if (!exists(reqFile)) {
      return { ok: false, skipped: false, error: `Arquivo ausente para self-test: ${reqFile}` };
    }
  }

  const tmpOut = path.join(os.tmpdir(), `audit-kit-selftest-${process.pid}-${Date.now()}.html`);
  try {
    const pyEnv = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
    const gen = spawnSync(python.bin, [
      ...(python.prefixArgs || []),
      genScript,
      '--input', demoAudit,
      '--board', demoBoard,
      '--output', tmpOut,
    ], { encoding: 'utf8', env: pyEnv });

    if (gen.status !== 0) {
      return {
        ok: false,
        error: `generate-report.py falhou (exit ${gen.status}): ${(gen.stderr || gen.stdout || '').trim()}`,
      };
    }

    if (!exists(tmpOut)) {
      return { ok: false, error: 'generate-report.py não gerou o arquivo HTML de teste.' };
    }
    const bytes = fs.statSync(tmpOut).size;
    if (bytes < 50_000) {
      return { ok: false, error: `HTML de self-test inesperadamente pequeno (${bytes} bytes).` };
    }

    const val = spawnSync(python.bin, [
      ...(python.prefixArgs || []),
      valScript,
      '--input', demoAudit,
      '--board', demoBoard,
    ], { encoding: 'utf8', env: pyEnv });

    if (val.status !== 0) {
      return {
        ok: false,
        error: `validate-report.py falhou (exit ${val.status}): ${(val.stderr || val.stdout || '').trim()}`,
      };
    }

    return {
      ok: true,
      bytes,
      pythonVersion: python.version,
      validatorSummary: (val.stdout || '').split(/\r?\n/)[0]?.trim() || 'PASSOU',
    };
  } finally {
    if (exists(tmpOut)) {
      try { fs.unlinkSync(tmpOut); } catch { /* ignore cleanup error */ }
    }
  }
}

export function applyOpenSpecProject({ projectDir, scope = 'project', dryRun = false }) {
  const root = path.resolve(projectDir);
  const openspecDir = path.join(root, 'openspec');
  const configPath = path.join(openspecDir, 'config.yaml');
  const agentsMdPath = path.join(root, 'AGENTS.md');
  const tplConfig = path.join(PKG_ROOT, 'core', 'openspec', 'templates', 'config.yaml');
  const tplAgents = path.join(PKG_ROOT, 'core', 'openspec', 'templates', 'AGENTS.audit-openspec.md');

  const cli = findOpenSpecCli();
  let initMode = 'existing';
  let cliMissingWarning = false;

  if (!exists(configPath)) {
    if (cli && !dryRun) {
      const res = spawnSync(
        cli.bin,
        ['init', '--tools', 'none', '--language', 'pt-BR', '--no-animation', '--scope', scope, root],
        { encoding: 'utf8', shell: process.platform === 'win32' }
      );
      if (res.status === 0 && exists(configPath)) {
        initMode = 'cli';
      } else {
        // Fallback to deterministic scaffold if CLI fails in unusual env
        mkdirp(path.join(openspecDir, 'specs'), dryRun);
        mkdirp(path.join(openspecDir, 'changes'), dryRun);
        copyFileIdempotent(tplConfig, configPath, { dryRun, preserveExisting: true });
        initMode = 'template-fallback';
      }
    } else {
      if (!cli) cliMissingWarning = true;
      mkdirp(path.join(openspecDir, 'specs'), dryRun);
      mkdirp(path.join(openspecDir, 'changes'), dryRun);
      copyFileIdempotent(tplConfig, configPath, { dryRun, preserveExisting: true });
      initMode = dryRun ? 'dry-run' : 'template';
    }
  } else if (!cli) {
    cliMissingWarning = true;
  }

  const agentsTplContent = fs.readFileSync(tplAgents, 'utf8');
  const agentsStatus = upsertMarkedBlock(
    agentsMdPath,
    AGENTS_START_MARKER,
    AGENTS_END_MARKER,
    agentsTplContent,
    { dryRun }
  );

  return {
    projectDir: root,
    cliVersion: cli?.version || null,
    cliMissingWarning,
    initMode,
    configPath,
    agentsMdPath,
    agentsStatus,
  };
}

export function executeInstall({
  pkg,
  catalog,
  adapters,
  scope,
  homeDir = resolveHomeDir(),
  projectDir = process.cwd(),
  selectedIds,
  requestedHarnesses = null,
  openspecProjectDir = null,
  force = false,
  dryRun = false,
  skipSelfTest = false,
  onSkillCopied = null,
}) {
  const { selected: harnesses, skipped: skippedHarnesses, fallbackUsed } = detectHarnesses({
    adapters,
    scope,
    homeDir,
    projectDir,
    requestedIds: requestedHarnesses,
  });

  const selectedSet = new Set(selectedIds);
  const skillItems = catalog.items.filter((it) => it.kind === 'skill' && selectedSet.has(it.id));
  const installPersonas = selectedSet.has('personas');
  const installOpenSpec = selectedSet.has('openspec-bundle');

  const totals = { created: 0, updated: 0, unchanged: 0, preserved: 0 };
  const installedSkillDirs = [];
  const installedPersonaFiles = [];
  let primaryAuditSkillDir = null;

  // 1. Copy selected audit skills into every target harness
  const totalSkillOps = skillItems.length * harnesses.length;
  let doneSkillOps = 0;

  for (const h of harnesses) {
    for (const item of skillItems) {
      const srcDir = path.join(PKG_ROOT, item.path);
      const dstDir = path.join(h.skills, item.id);
      const stats = copyTreeIdempotent(srcDir, dstDir, { dryRun });
      totals.created += stats.created;
      totals.updated += stats.updated;
      totals.unchanged += stats.unchanged;
      installedSkillDirs.push(dstDir);
      if (item.id === 'full-project-audit' && !primaryAuditSkillDir) {
        primaryAuditSkillDir = dstDir;
      }
      doneSkillOps++;
      if (onSkillCopied) onSkillCopied(doneSkillOps, totalSkillOps, h.id, item.id);
    }
  }

  // 2. Copy personas into agents harness (scope-aware)
  let personasSummary = null;
  if (installPersonas) {
    const agentsHarness = resolveHarnessPaths(
      adapters.harnesses.find((h) => h.id === 'agents'),
      scope,
      { homeDir, projectDir }
    );
    const srcPersonasDir = path.join(PKG_ROOT, 'core', 'personas');
    const entries = fs.readdirSync(srcPersonasDir).filter((f) => f.endsWith('.md')).sort();
    let pCreated = 0, pUpdated = 0, pUnchanged = 0, pPreserved = 0;

    for (const file of entries) {
      const src = path.join(srcPersonasDir, file);
      const isModels = file === 'modelos-personas.md';
      const dst = isModels ? agentsHarness.personasModels : path.join(agentsHarness.personas, file);
      const res = copyFileIdempotent(src, dst, { dryRun, preserveExisting: isModels && !force });
      if (res.status === 'created') { pCreated++; totals.created++; }
      else if (res.status === 'updated') { pUpdated++; totals.updated++; }
      else if (res.status === 'preserved') { pPreserved++; totals.preserved++; }
      else { pUnchanged++; totals.unchanged++; }
      if (!isModels || res.status !== 'preserved') {
        installedPersonaFiles.push(dst);
      }
    }

    personasSummary = {
      dir: agentsHarness.personas,
      modelsFile: agentsHarness.personasModels,
      count: entries.filter((f) => f !== 'modelos-personas.md').length,
      created: pCreated,
      updated: pUpdated,
      unchanged: pUnchanged,
      preserved: pPreserved,
    };
  }

  // 3. OpenSpec bundle (F3)
  let openspecSummary = null;
  if (installOpenSpec) {
    const opsxSkillsRoot = path.join(PKG_ROOT, 'core', 'openspec', 'skills');
    const opsxSkillNames = fs.readdirSync(opsxSkillsRoot).filter((d) => isDir(path.join(opsxSkillsRoot, d))).sort();

    for (const h of harnesses) {
      for (const name of opsxSkillNames) {
        const srcDir = path.join(opsxSkillsRoot, name);
        const dstDir = path.join(h.skills, name);
        const stats = copyTreeIdempotent(srcDir, dstDir, { dryRun });
        totals.created += stats.created;
        totals.updated += stats.updated;
        totals.unchanged += stats.unchanged;
        installedSkillDirs.push(dstDir);
      }
    }

    let projectSetup = null;
    if (openspecProjectDir) {
      projectSetup = applyOpenSpecProject({
        projectDir: openspecProjectDir,
        scope,
        dryRun,
      });
    }

    openspecSummary = {
      skillsCount: opsxSkillNames.length,
      skillsNames: opsxSkillNames,
      projectSetup,
    };
  }

  // 4. Write installation manifest
  const manifestPath = manifestPathFor(scope, { homeDir, projectDir });
  const manifest = {
    schema_version: '1.0',
    kit: pkg.name,
    version: pkg.version,
    scope,
    installedAt: new Date().toISOString(),
    projectDir: scope === 'project' ? path.resolve(projectDir) : null,
    harnesses: harnesses.map((h) => ({ id: h.id, skillsDir: h.skills })),
    skills: skillItems.map((s) => s.id),
    personas: personasSummary ? { dir: personasSummary.dir, modelsFile: personasSummary.modelsFile, count: personasSummary.count } : null,
    openspec: openspecSummary
      ? {
          skillsCount: openspecSummary.skillsCount,
          skillsNames: openspecSummary.skillsNames,
          projectDir: openspecSummary.projectSetup?.projectDir || null,
          agentsMdPath: openspecSummary.projectSetup?.agentsMdPath || null,
        }
      : null,
    installedSkillDirs: [...new Set(installedSkillDirs)],
    installedPersonaFiles: [...new Set(installedPersonaFiles)],
  };
  writeJsonAtomic(manifestPath, manifest, { dryRun });

  // 5. Self-test
  let selfTest = { ok: true, skipped: true };
  if (!skipSelfTest && !dryRun && primaryAuditSkillDir) {
    selfTest = runSelfTest({ skillDir: primaryAuditSkillDir });
  }

  return {
    scope,
    harnesses,
    skippedHarnesses,
    fallbackUsed,
    skillItems,
    personasSummary,
    openspecSummary,
    totals,
    manifestPath,
    selfTest,
  };
}

export function executeDoctor({ adapters, scope = 'auto', homeDir = resolveHomeDir(), projectDir = process.cwd() }) {
  const scopesToCheck = [];
  if (scope === 'auto') {
    if (exists(manifestPathFor('project', { homeDir, projectDir }))) scopesToCheck.push('project');
    if (exists(manifestPathFor('global', { homeDir, projectDir }))) scopesToCheck.push('global');
    if (scopesToCheck.length === 0) scopesToCheck.push('global');
  } else {
    scopesToCheck.push(scope);
  }

  const errors = [];
  const warnings = [];
  const checks = [];

  const python = findPython();
  if (python) {
    checks.push({ ok: true, label: `Python: ${python.version}` });
  } else {
    errors.push('Python 3 não encontrado no PATH (exigido pelo gerador/validador de relatório).');
  }

  const opsxCli = findOpenSpecCli();
  checks.push({
    ok: Boolean(opsxCli),
    optional: true,
    label: opsxCli ? `OpenSpec CLI: v${opsxCli.version}` : 'OpenSpec CLI: não instalado (opcional — npm i -g @fission-ai/openspec)',
  });

  let selfTestSkillDir = null;

  for (const sc of scopesToCheck) {
    const mPath = manifestPathFor(sc, { homeDir, projectDir });
    const manifest = readJsonIfExists(mPath);
    if (!manifest) {
      errors.push(`Nenhuma instalação encontrada no escopo "${sc}" (manifesto ausente em ${mPath}).`);
      continue;
    }

    checks.push({ ok: true, label: `Escopo ${sc}: audit-kit v${manifest.version} (${manifest.skills.length} skills)` });

    for (const h of manifest.harnesses || []) {
      if (!isDir(h.skillsDir)) {
        errors.push(`Diretório de skills ausente para harness ${h.id}: ${h.skillsDir}`);
        continue;
      }
      let missing = 0;
      for (const sid of manifest.skills || []) {
        const sDir = path.join(h.skillsDir, sid);
        if (!exists(path.join(sDir, 'SKILL.md'))) {
          errors.push(`Skill ausente ou incompleta (${h.id}): ${sid} em ${sDir}`);
          missing++;
        } else if (sid === 'full-project-audit' && !selfTestSkillDir) {
          selfTestSkillDir = sDir;
        }
      }
      if (missing === 0) {
        checks.push({ ok: true, label: `Harness ${h.id} (${sc}): ${manifest.skills.length}/${manifest.skills.length} skills íntegras` });
      }
    }

    if (manifest.personas) {
      if (!isDir(manifest.personas.dir)) {
        errors.push(`Pasta de personas ausente: ${manifest.personas.dir}`);
      } else {
        const count = fs.readdirSync(manifest.personas.dir).filter((f) => f.endsWith('.md')).length;
        checks.push({ ok: true, label: `Personas (${sc}): ${count} arquivos em ${manifest.personas.dir}` });
      }
    }

    if (manifest.openspec) {
      const targetDir = manifest.openspec.projectDir;
      if (targetDir && !exists(path.join(targetDir, 'openspec', 'config.yaml'))) {
        warnings.push(`OpenSpec marcado como instalado, mas openspec/config.yaml não foi encontrado em ${targetDir}.`);
      } else if (targetDir) {
        checks.push({ ok: true, label: `OpenSpec (${sc}): ${manifest.openspec.skillsCount} skills + config.yaml em ${targetDir}` });
      }
      if (!opsxCli) {
        warnings.push('Bundle OpenSpec instalado sem o CLI global `openspec` — instale com: npm install -g @fission-ai/openspec');
      }
    }
  }

  let selfTest = null;
  if (selfTestSkillDir && python) {
    selfTest = runSelfTest({ skillDir: selfTestSkillDir });
    if (selfTest.ok) {
      checks.push({ ok: true, label: `Self-test: generate-report + validate-report PASS (${selfTest.bytes} bytes)` });
    } else {
      errors.push(`Self-test falhou: ${selfTest.error}`);
    }
  } else if (!selfTestSkillDir && errors.length === 0) {
    warnings.push('Skill full-project-audit não encontrada para rodar self-test.');
  }

  return {
    ok: errors.length === 0,
    scopes: scopesToCheck,
    checks,
    warnings,
    errors,
    selfTest,
  };
}

export function executeUninstall({ scope, homeDir = resolveHomeDir(), projectDir = process.cwd(), dryRun = false }) {
  const mPath = manifestPathFor(scope, { homeDir, projectDir });
  const manifest = readJsonIfExists(mPath);
  if (!manifest) {
    throw new CliError(`Nenhuma instalação gerenciada encontrada no escopo "${scope}" (${mPath}).`, 1);
  }

  const removedSkills = [];
  const removedPersonas = [];
  let agentsMdResult = null;

  for (const dir of manifest.installedSkillDirs || []) {
    if (exists(dir)) {
      if (!dryRun) fs.rmSync(dir, { recursive: true, force: true });
      removedSkills.push(dir);
    }
  }

  for (const file of manifest.installedPersonaFiles || []) {
    if (exists(file)) {
      if (!dryRun) fs.unlinkSync(file);
      removedPersonas.push(file);
    }
  }

  if (manifest.openspec?.agentsMdPath) {
    agentsMdResult = removeMarkedBlock(
      manifest.openspec.agentsMdPath,
      AGENTS_START_MARKER,
      AGENTS_END_MARKER,
      { dryRun }
    );
  }

  if (!dryRun && exists(mPath)) {
    fs.unlinkSync(mPath);
  }

  return {
    scope,
    manifestPath: mPath,
    removedSkills,
    removedPersonas,
    agentsMdResult,
    openspecPreservedDir: manifest.openspec?.projectDir ? path.join(manifest.openspec.projectDir, 'openspec') : null,
  };
}
