#!/usr/bin/env node
// audit-kit CLI — install | list | doctor | update | rebuild | serve | uninstall
// Zero deps, Node >= 18. Identidade visual da família Spec Monitor Kit (#D4F53C).

import path from 'node:path';
import {
  c,
  padVisible,
  rail,
  railEnd,
  renderBanner,
  renderDoneBar,
  renderPriorityTag,
  renderProgress,
  renderStep,
} from './colors.mjs';
import {
  CliError,
  executeDoctor,
  executeInstall,
  executeUninstall,
  loadPackageMeta,
} from './lib/engine.mjs';
import { isDir, resolveHomeDir } from './lib/fs-utils.mjs';
import { CancelledError, createPromptSession } from './lib/prompts.mjs';
import { hasAuditDataset, rebuildProjectReport } from './lib/rebuild.mjs';
import {
  createReportServer,
  DEFAULT_HOST,
  DEFAULT_PORT,
  openInBrowser,
  resolveReportTarget,
} from './lib/serve.mjs';
import {
  buildInstallArgsFromManifest,
  compareSemver,
  fetchLatestRelease,
  readInstalledManifests,
  REPO_SLUG,
  runTagInstall,
  summarizeReleaseNotes,
} from './lib/update.mjs';

const out = (s = '') => process.stdout.write(s + '\n');
const err = (s = '') => process.stderr.write(s + '\n');

function parseArgs(argv) {
  const args = argv.slice(2);
  let cmd = null;
  const opts = {
    scope: null,
    project: null,
    skills: null,
    harnesses: null,
    all: false,
    personas: null,
    withOpenspec: null,
    yes: false,
    force: false,
    dryRun: false,
    skipSelfTest: false,
    check: false,
    offline: false,
    noRebuild: false,
    skipValidate: false,
    input: null,
    output: null,
    board: null,
    file: null,
    host: null,
    port: null,
    open: false,
    json: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!cmd && !a.startsWith('-')) {
      cmd = a;
      continue;
    }
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '-v' || a === '--version') opts.version = true;
    else if (a === '--yes' || a === '-y' || a === '--unattended') opts.yes = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--skip-selftest') opts.skipSelfTest = true;
    else if (a === '--check') opts.check = true;
    else if (a === '--offline') opts.offline = true;
    else if (a === '--no-rebuild') opts.noRebuild = true;
    else if (a === '--skip-validate') opts.skipValidate = true;
    else if (a === '--open') opts.open = true;
    else if (a === '--no-open') opts.open = false;
    else if (a === '--all') opts.all = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--with-openspec') opts.withOpenspec = true;
    else if (a === '--no-openspec') opts.withOpenspec = false;
    else if (a === '--personas') opts.personas = true;
    else if (a === '--no-personas') opts.personas = false;
    else if (a === '--scope' || a.startsWith('--scope=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val || !['global', 'project', 'auto', 'all'].includes(val)) {
        throw new CliError(`Valor inválido para --scope: "${val || ''}". Use global, project ou all.`, 2);
      }
      opts.scope = val;
    } else if (a === '--project' || a.startsWith('--project=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --project exige um caminho de diretório.', 2);
      opts.project = path.resolve(val);
    } else if (a === '--skills' || a.startsWith('--skills=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --skills exige uma lista separada por vírgula.', 2);
      opts.skills = val.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a === '--harnesses' || a.startsWith('--harnesses=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --harnesses exige uma lista separada por vírgula.', 2);
      opts.harnesses = val.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a === '--input' || a.startsWith('--input=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --input exige o caminho do audit-data.json.', 2);
      opts.input = path.resolve(val);
    } else if (a === '--output' || a.startsWith('--output=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --output exige o caminho do report.html.', 2);
      opts.output = path.resolve(val);
    } else if (a === '--board' || a.startsWith('--board=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --board exige o caminho do correction-board.json.', 2);
      opts.board = path.resolve(val);
    } else if (a === '--file' || a.startsWith('--file=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --file exige o caminho do report.html ou diretório.', 2);
      opts.file = path.resolve(val);
    } else if (a === '--host' || a.startsWith('--host=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      if (!val) throw new CliError('Flag --host exige um endereço IP ou hostname.', 2);
      opts.host = val.trim();
    } else if (a === '--port' || a.startsWith('--port=')) {
      const val = a.includes('=') ? a.split('=').slice(1).join('=') : args[++i];
      const num = Number.parseInt(val || '', 10);
      if (!Number.isInteger(num) || num < 1 || num > 65535) {
        throw new CliError(`Valor inválido para --port: "${val || ''}". Use um inteiro entre 1 e 65535.`, 2);
      }
      opts.port = num;
    } else {
      throw new CliError(`Opção desconhecida: "${a}". Rode "audit-kit --help" para ver o uso.`, 2);
    }
  }

  return { cmd: cmd || 'install', opts };
}

function printHelp(version) {
  out(renderBanner(version));
  out('');
  out(`${c.white('Uso:')}`);
  out(`  ${c.limeBold('npx --yes github:Rafaelmms/audit-kit')} ${c.ink('[comando] [opções]')}`);
  out('');
  out(`${c.white('Comandos:')}`);
  out(`  ${padVisible(c.limeBold('install'), 16)} ${c.ink('Instala skills, personas e OpenSpec (padrão, interativo)')}`);
  out(`  ${padVisible(c.limeBold('list'), 16)} ${c.ink('Lista o catálogo instalável (catalog.json) com trilhas e origens')}`);
  out(`  ${padVisible(c.limeBold('doctor'), 16)} ${c.ink('Audita instalação, harnesses, Python, OpenSpec e checa updates')}`);
  out(`  ${padVisible(c.limeBold('update'), 16)} ${c.ink('Verifica releases no GitHub, atualiza e regera audit/latest/report.html')}`);
  out(`  ${padVisible(c.limeBold('rebuild'), 16)} ${c.ink('Regera audit/latest/report.html com o template mais recente sem reescanear')}`);
  out(`  ${padVisible(c.limeBold('serve'), 16)} ${c.ink('Sobe audit/latest/report.html em uma porta local livre (127.0.0.1)')}`);
  out(`  ${padVisible(c.limeBold('uninstall'), 16)} ${c.ink('Remove de forma limpa apenas artefatos gerenciados pelo audit-kit')}`);
  out('');
  out(`${c.white('Opções principais (install):')}`);
  out(`  ${padVisible(c.ink('--scope <global|project>'), 28)} ${c.muted('Define o escopo sem perguntar')}`);
  out(`  ${padVisible(c.ink('--project <dir>'), 28)} ${c.muted('Diretório do repositório alvo (padrão: cwd)')}`);
  out(`  ${padVisible(c.ink('--skills <a,b,c>'), 28)} ${c.muted('Seleciona skills específicas do catalog.json')}`);
  out(`  ${padVisible(c.ink('--all'), 28)} ${c.muted('Seleciona todos os itens, incluindo openspec-bundle')}`);
  out(`  ${padVisible(c.ink('--with-openspec'), 28)} ${c.muted('Instala 13 skills openspec* + init + AGENTS.md')}`);
  out(`  ${padVisible(c.ink('--no-openspec'), 28)} ${c.muted('Pula o bundle OpenSpec sem perguntar')}`);
  out(`  ${padVisible(c.ink('--no-personas'), 28)} ${c.muted('Não instala a equipe de personas')}`);
  out(`  ${padVisible(c.ink('--harnesses <a,b>'), 28)} ${c.muted('Força harnesses específicos (codex,claude,agents,devin)')}`);
  out(`  ${padVisible(c.ink('--yes / --unattended'), 28)} ${c.muted('Modo não-interativo (aceita padrões)')}`);
  out(`  ${padVisible(c.ink('--force'), 28)} ${c.muted('Sobrescreve modelos-personas.md mesmo se customizado')}`);
  out(`  ${padVisible(c.ink('--dry-run'), 28)} ${c.muted('Simula ações sem gravar arquivos')}`);
  out(`  ${padVisible(c.ink('--skip-selftest'), 28)} ${c.muted('Pula a execução do self-test Python ao final')}`);
  out(`  ${padVisible(c.ink('--json'), 28)} ${c.muted('Saída estruturada em JSON (list / doctor / update)')}`);
  out('');
  out(`${c.white('Opções (update / rebuild / serve / doctor):')}`);
  out(`  ${padVisible(c.ink('--check'), 28)} ${c.muted('No update: apenas verifica se há nova versão, sem aplicar')}`);
  out(`  ${padVisible(c.ink('--no-rebuild'), 28)} ${c.muted('No update: não regera audit/latest/report.html automaticamente')}`);
  out(`  ${padVisible(c.ink('--input / --output / --board'), 28)} ${c.muted('No rebuild: caminhos explícitos do dataset, HTML e Kanban')}`);
  out(`  ${padVisible(c.ink('--offline'), 28)} ${c.muted('No doctor: pula a verificação de release no GitHub')}`);
  out(`  ${padVisible(c.ink('--port <num>'), 28)} ${c.muted(`No serve: porta fixa (padrão: porta livre a partir de ${DEFAULT_PORT})`)}`);
  out(`  ${padVisible(c.ink('--file <caminho>'), 28)} ${c.muted('No serve: caminho explícito para o report.html')}`);
  out(`  ${padVisible(c.ink('--open'), 28)} ${c.muted('No serve: abre automaticamente no navegador padrão')}`);
}

function cmdList(meta, opts) {
  if (opts.json) {
    out(JSON.stringify(meta.catalog, null, 2));
    return 0;
  }

  out(renderBanner(meta.pkg.version, 'catálogo instalável (catalog.json)'));
  out('');
  out(`  ${padVisible(c.limeBold('ID'), 34)} ${padVisible(c.limeBold('PRIORIDADE'), 12)} ${padVisible(c.limeBold('TRILHA'), 9)} ${c.limeBold('DESCRIÇÃO / ORIGEM')}`);
  out(`  ${c.dim('─'.repeat(104))}`);

  for (const it of meta.catalog.items) {
    const mark = it.default || it.required ? c.limeBold('●') : c.dim('○');
    const id = padVisible(`${mark} ${c.white(it.id)}`, 34);
    const prio = renderPriorityTag(it.priority);
    const tracks = padVisible(c.blue((it.tracks || []).join('/')), 9);
    out(`  ${id} ${prio} ${tracks} ${c.ink(it.desc)}`);
    out(`  ${' '.repeat(57)} ${c.dim(`${it.src} · ${it.repo}`)}`);
  }

  out('');
  out(`  ${c.limeBold('●')} ${c.muted('selecionado por padrão')}   ${c.dim('○')} ${c.muted('opcional (habilite no wizard ou com --with-openspec / --all)')}`);
  return 0;
}

async function cmdInstall(meta, opts) {
  const { pkg, catalog, adapters } = meta;
  const homeDir = resolveHomeDir();
  const interactive = !opts.yes;
  const prompt = interactive ? createPromptSession() : null;

  try {
    out(renderBanner(pkg.version));
    if (opts.dryRun) {
      out(c.yellowBold('  [DRY-RUN] Nenhum arquivo será gravado ou modificado.'));
    }

    // -------------------------------------------------------- [1/5] Escopo
    out(renderStep(1, 5, 'Escopo da instalação'));
    let scope = opts.scope;
    let projectDir = opts.project || process.cwd();

    if (scope === 'auto') scope = null;
    if (!scope) {
      if (interactive) {
        out(rail(`${c.limeBold('▸ [G] Global')}   ${c.muted('→ ~/.codex · ~/.claude · ~/.agents · ~/.config/devin')}`));
        out(rail(`  ${c.ink('[P] Projeto')}  ${c.muted('→ <repo>/.agents/skills · .claude/skills · .devin/skills')}`));
        scope = await prompt.askScope(opts.project ? 'project' : 'global');
      } else {
        scope = opts.project ? 'project' : 'global';
        out(rail(`${c.limeBold(scope === 'global' ? '[G] Global' : '[P] Projeto')} ${c.dim('(modo --yes)')}`));
      }
    } else {
      out(rail(`${c.limeBold(scope === 'global' ? '[G] Global' : '[P] Projeto')} ${c.dim('(via --scope)')}`));
    }

    if (scope === 'project') {
      if (interactive && !opts.project) {
        projectDir = path.resolve(await prompt.askText('Diretório do projeto alvo', projectDir));
      }
      if (!isDir(projectDir)) {
        throw new CliError(`Diretório de projeto não existe: ${projectDir}`, 2);
      }
      out(railEnd(`${c.okBold('✓')} ${c.ink(`Escopo projeto → ${projectDir}`)}`));
    } else {
      out(railEnd(`${c.okBold('✓')} ${c.ink(`Escopo global → ${homeDir}`)}`));
    }

    // -------------------------------------------------------- [2/5] Catálogo
    out(renderStep(2, 5, 'Catálogo de skills', `(catalog.json · ${catalog.items.length} itens)`));

    const catalogIds = new Set(catalog.items.map((it) => it.id));
    let selectedIds = new Set();

    if (opts.all) {
      for (const it of catalog.items) selectedIds.add(it.id);
    } else if (opts.skills) {
      for (const id of opts.skills) {
        if (!catalogIds.has(id)) {
          throw new CliError(`Item desconhecido em --skills: "${id}". Rode "audit-kit list" para ver os IDs.`, 2);
        }
        selectedIds.add(id);
      }
      for (const it of catalog.items) if (it.required) selectedIds.add(it.id);
      if (opts.personas !== false) selectedIds.add('personas');
      if (opts.withOpenspec === true) selectedIds.add('openspec-bundle');
    } else {
      for (const it of catalog.items) {
        if (it.default || it.required) selectedIds.add(it.id);
      }
      if (opts.personas === false) selectedIds.delete('personas');
      if (opts.personas === true) selectedIds.add('personas');
      if (opts.withOpenspec === true) selectedIds.add('openspec-bundle');
      if (opts.withOpenspec === false) selectedIds.delete('openspec-bundle');

      if (interactive) {
        selectedIds = await prompt.askCatalog(catalog.items, selectedIds);
      }
    }

    // Enforce explicit CLI overrides even after interactive selection
    if (opts.personas === false) selectedIds.delete('personas');
    if (opts.personas === true) selectedIds.add('personas');
    if (opts.withOpenspec === true) selectedIds.add('openspec-bundle');
    if (opts.withOpenspec === false) selectedIds.delete('openspec-bundle');

    // If user didn't pick openspec-bundle in catalog and didn't pass --no-openspec, ask directly (per plan UX)
    if (interactive && opts.withOpenspec === null && !opts.all && !selectedIds.has('openspec-bundle')) {
      const wantOpsx = await prompt.askYesNo('Instalar e integrar bundle OpenSpec (13 skills openspec* + init + AGENTS.md)?', false);
      if (wantOpsx) selectedIds.add('openspec-bundle');
    }

    let openspecProjectDir = null;
    if (selectedIds.has('openspec-bundle')) {
      if (scope === 'project') {
        openspecProjectDir = projectDir;
      } else if (opts.project) {
        openspecProjectDir = opts.project;
      } else if (interactive) {
        const applyHere = await prompt.askYesNo(`Inicializar OpenSpec + AGENTS.md no diretório atual (${process.cwd()})?`, true);
        if (applyHere) openspecProjectDir = process.cwd();
      }
    }

    const selectedSkillsCount = catalog.items.filter((it) => it.kind === 'skill' && selectedIds.has(it.id)).length;
    out(railEnd(`${c.okBold('✓')} ${c.ink(`${selectedSkillsCount} skill(s)`)}` +
      `${selectedIds.has('personas') ? c.blue(' + 7 personas') : ''}` +
      `${selectedIds.has('openspec-bundle') ? c.purpleBold(' + openspec-bundle') : ''}`));

    // -------------------------------------------------------- [3/5] Harnesses & cópia
    out(renderStep(3, 5, 'Harnesses & cópia idempotente'));

    const res = executeInstall({
      pkg,
      catalog,
      adapters,
      scope,
      homeDir,
      projectDir,
      selectedIds: [...selectedIds],
      requestedHarnesses: opts.harnesses,
      openspecProjectDir,
      force: opts.force,
      dryRun: opts.dryRun,
      skipSelfTest: opts.skipSelfTest,
    });

    const detectedNames = res.harnesses.map((h) => c.okBold(h.id)).join(c.dim(' · '));
    const skippedNote = res.skippedHarnesses.length > 0
      ? c.dim(` (${res.skippedHarnesses.map((h) => h.id).join(', ')} ausente, pulado)`)
      : '';
    out(rail(`Harnesses: ${detectedNames}${skippedNote}`));
    if (res.fallbackUsed) {
      out(rail(c.yellow('Nenhum harness pré-existente encontrado — criado padrão cross-harness ~/.agents/skills.')));
    }

    const bar = renderProgress(res.skillItems.length, res.skillItems.length);
    const destSummary = res.harnesses.map((h) => h.skills).join('  ');
    out(rail(`${bar} ${c.white(`${res.skillItems.length}/${res.skillItems.length} skills`)} ${c.okBold('ok')}`));
    out(rail(c.muted(`Destinos: ${destSummary}`)));
    out(rail(c.dim(`Arquivos: ${res.totals.created} created · ${res.totals.updated} updated · ${res.totals.unchanged} unchanged` +
      (res.totals.preserved ? ` · ${res.totals.preserved} preserved` : ''))));

    if (res.personasSummary) {
      const p = res.personasSummary;
      const preservedMsg = p.preserved > 0 ? c.dim(' (modelos-personas.md preservado; use --force p/ sobrescrever)') : '';
      out(railEnd(`${c.okBold('✓')} ${c.ink(`${p.count} personas instaladas em ${p.dir}`)}${preservedMsg}`));
    } else {
      out(railEnd(c.dim('Personas não selecionadas.')));
    }

    // -------------------------------------------------------- [4/5] OpenSpec
    out(renderStep(4, 5, 'Integração OpenSpec'));
    if (res.openspecSummary) {
      const osum = res.openspecSummary;
      out(rail(`${c.purpleBold(`✓ ${osum.skillsCount} skills openspec*`)} copiadas para os harnesses detectados`));
      if (osum.projectSetup) {
        const ps = osum.projectSetup;
        const initLabel = ps.initMode === 'cli'
          ? `openspec init executado (CLI v${ps.cliVersion})`
          : ps.initMode === 'existing'
            ? 'openspec/config.yaml já existente (preservado)'
            : 'openspec/ estruturado via template pt-BR';
        out(rail(`${c.okBold('✓')} ${c.ink(initLabel)} em ${c.muted(ps.projectDir)}`));
        if (ps.cliMissingWarning) {
          out(rail(c.yellow('Aviso: CLI `openspec` não encontrado — instale globalmente com: npm install -g @fission-ai/openspec')));
        }
        out(railEnd(`${c.okBold('✓')} ${c.ink(`AGENTS.md (${ps.agentsStatus})`)} → convenção auditoria + OpenSpec aplicada`));
      } else {
        out(railEnd(c.dim('Escopo global sem --project: skills instaladas; rode `openspec init` dentro de cada repo alvo.')));
      }
    } else {
      out(railEnd(c.dim('Não selecionado (habilite depois com --with-openspec).')));
    }

    // -------------------------------------------------------- [5/5] Self-test
    out(renderStep(5, 5, 'Self-test do gerador e validador'));
    if (opts.dryRun || opts.skipSelfTest) {
      out(railEnd(c.dim(opts.dryRun ? 'Pulado em --dry-run.' : 'Pulado via --skip-selftest.')));
    } else if (res.selfTest.skipped) {
      out(railEnd(c.yellow('Pulado (full-project-audit não selecionado).')));
    } else if (res.selfTest.ok) {
      out(rail(`${c.muted(`generate-report.py (demo-audit.json) → ${res.selfTest.bytes.toLocaleString('pt-BR')} bytes`)}`));
      out(railEnd(`${c.okBold('PASS ✓')} ${c.ink(res.selfTest.validatorSummary)} ${c.dim(`(${res.selfTest.pythonVersion})`)}`));
    } else {
      out(railEnd(`${c.redBold('FAIL ✗')} ${c.red(res.selfTest.error)}`));
      return 1;
    }

    out(renderDoneBar('Instalação concluída — rode /full-project-audit no seu agente (ou audit-kit doctor)'));
    return 0;
  } finally {
    if (prompt) prompt.close();
  }
}

async function cmdDoctor(meta, opts) {
  const homeDir = resolveHomeDir();
  const projectDir = opts.project || process.cwd();
  const res = executeDoctor({
    adapters: meta.adapters,
    scope: opts.scope || 'auto',
    homeDir,
    projectDir,
  });

  const skipCheck = opts.offline || process.env.AUDIT_KIT_NO_UPDATE_CHECK === '1';
  if (!skipCheck) {
    const latest = await fetchLatestRelease({ timeoutMs: 2500 });
    if (latest.ok) {
      const manifests = readInstalledManifests({ scope: opts.scope || 'auto', homeDir, projectDir })
        .filter((m) => m.manifest && m.manifest.version);
      const versions = manifests.length > 0 ? manifests.map((m) => m.manifest.version) : [meta.pkg.version];
      const oldest = versions.sort(compareSemver)[0];
      res.update = {
        installedVersion: oldest,
        latestVersion: latest.version,
        latestTag: latest.tag,
        updateAvailable: compareSemver(oldest, latest.version) < 0,
      };
      if (res.update.updateAvailable) {
        res.warnings.push(
          `Nova versão disponível: v${oldest} → ${latest.tag} (atualize com: npx --yes github:${REPO_SLUG} update)`,
        );
      } else {
        res.checks.push({ ok: true, label: `Release GitHub: atualizado (${latest.tag})` });
      }
    }
  }

  if (opts.json) {
    out(JSON.stringify(res, null, 2));
    return res.ok ? 0 : 1;
  }

  out(renderBanner(meta.pkg.version, 'doctor — diagnóstico do ambiente'));
  out('');
  for (const ch of res.checks) {
    const icon = ch.ok ? c.okBold('✓') : ch.optional ? c.yellow('○') : c.redBold('✗');
    out(`  ${icon} ${ch.ok ? c.ink(ch.label) : c.muted(ch.label)}`);
  }
  for (const w of res.warnings) {
    out(`  ${c.yellowBold('!')} ${c.yellow(`warn: ${w}`)}`);
  }
  for (const e of res.errors) {
    out(`  ${c.redBold('✗')} ${c.red(`error: ${e}`)}`);
  }
  out('');
  if (res.ok) {
    out(renderDoneBar(`doctor: 0 error(s), ${res.warnings.length} warn(s) — ambiente pronto`));
    return 0;
  }
  out(`  ${c.redBold(`doctor: ${res.errors.length} error(s), ${res.warnings.length} warn(s)`)}`);
  return 1;
}

async function cmdUpdate(meta, opts) {
  const homeDir = resolveHomeDir();
  const projectDir = opts.project || process.cwd();
  const scope = opts.scope || 'auto';
  const latest = await fetchLatestRelease({ timeoutMs: 6000 });

  if (!latest.ok) {
    if (opts.json) {
      out(JSON.stringify({ ok: false, error: latest.error }, null, 2));
      return 1;
    }
    throw new CliError(`Não foi possível consultar a última release em ${REPO_SLUG}: ${latest.error}`, 1);
  }

  const installed = readInstalledManifests({ scope, homeDir, projectDir });
  const targets = installed
    .filter((entry) => entry.manifest)
    .map((entry) => {
      const cur = entry.manifest.version || '0.0.0';
      const cmp = compareSemver(cur, latest.version);
      return {
        scope: entry.scope,
        manifestPath: entry.manifestPath,
        projectDir: entry.manifest.projectDir || null,
        currentVersion: cur,
        latestVersion: latest.version,
        latestTag: latest.tag,
        updateAvailable: cmp < 0,
        manifest: entry.manifest,
      };
    });

  const payload = {
    ok: true,
    cliVersion: meta.pkg.version,
    latest: {
      tag: latest.tag,
      version: latest.version,
      name: latest.name,
      url: latest.htmlUrl,
      publishedAt: latest.publishedAt,
    },
    targets: targets.map(({ manifest: _m, ...rest }) => rest),
    updateAvailable: targets.length > 0
      ? targets.some((t) => t.updateAvailable)
      : compareSemver(meta.pkg.version, latest.version) < 0,
    checkedOnly: Boolean(opts.check),
  };

  if (opts.json && opts.check) {
    out(JSON.stringify(payload, null, 2));
    return 0;
  }

  if (!opts.json) {
    out(renderBanner(meta.pkg.version, opts.check ? 'update --check — verificar nova versão' : 'update — atualizar ferramenta local'));
    out('');
    out(rail(`${c.white('Repositório:')} ${c.ink(REPO_SLUG)}  ${c.dim('·')}  ${c.white('Última release:')} ${c.limeBold(latest.tag)}`));
    if (targets.length === 0) {
      const cmp = compareSemver(meta.pkg.version, latest.version);
      out(railEnd(c.muted(`Nenhuma instalação local registrada (CLI atual: v${meta.pkg.version}).`)));
      if (cmp < 0) {
        out('');
        out(`  ${c.yellowBold('!')} ${c.yellow(`Nova versão disponível: v${meta.pkg.version} → ${latest.tag}`)}`);
      }
      out('');
      out(c.muted(`  Para instalar: npx --yes github:${REPO_SLUG}#${latest.tag} install`));
      return 0;
    }

    for (const t of targets) {
      const where = t.scope === 'project' ? `project (${t.projectDir || projectDir})` : `global (${homeDir})`;
      const statusTxt = t.updateAvailable
        ? c.yellowBold(`v${t.currentVersion} → ${latest.tag} (atualização disponível)`)
        : c.okBold(`v${t.currentVersion} (atualizado)`);
      out(rail(`${c.white(where)}: ${statusTxt}`));
    }

    const notes = summarizeReleaseNotes(latest.body);
    if (payload.updateAvailable && notes.length > 0) {
      out(rail(c.dim('Novidades:')));
      for (const line of notes) out(rail(c.muted(`  ${line}`)));
    }
    out(railEnd(c.dim(latest.htmlUrl)));
  }

  const toUpdate = opts.force ? targets : targets.filter((t) => t.updateAvailable);

  if (opts.check) {
    if (!opts.json) {
      out('');
      if (payload.updateAvailable) {
        out(`  ${c.limeBold('→')} ${c.ink(`Rode ${c.limeBold(`npx --yes github:${REPO_SLUG} update`)} para atualizar preservando suas configurações.`)}`);
      } else {
        out(renderDoneBar(`Tudo atualizado (${latest.tag})`));
      }
    }
    return 0;
  }

  if (toUpdate.length === 0) {
    if (opts.json) {
      out(JSON.stringify({ ...payload, updated: [] }, null, 2));
    } else {
      out('');
      out(renderDoneBar(`Tudo já está na versão mais recente (${latest.tag})`));
    }
    return 0;
  }

  const interactive = !opts.yes && !opts.json;
  if (interactive) {
    const prompt = createPromptSession();
    try {
      out('');
      const go = await prompt.askYesNo(
        `Atualizar ${toUpdate.length} instalação(ões) para ${latest.tag} preservando skills, personas e OpenSpec?`,
        true,
      );
      if (!go) {
        out(c.yellow('Atualização cancelada — nada alterado.'));
        return 0;
      }
    } finally {
      prompt.close();
    }
  }

  const updated = [];
  for (const t of toUpdate) {
    const installArgs = buildInstallArgsFromManifest(t.manifest, {
      force: opts.force,
      dryRun: opts.dryRun,
      skipSelfTest: opts.skipSelfTest,
    });
    if (!opts.json) {
      out('');
      out(c.limeBold(`▸ Atualizando escopo ${t.scope} para ${latest.tag}…`));
    }
    const res = runTagInstall({ tag: latest.tag, installArgs });
    if (!res.ok) {
      throw new CliError(`Falha ao atualizar escopo ${t.scope} para ${latest.tag} (exit ${res.status}).`, res.status || 1);
    }
    updated.push({ scope: t.scope, from: t.currentVersion, to: latest.version });
  }

  const rebuilt = [];
  if (!opts.noRebuild) {
    const candidateDirs = new Set();
    for (const t of toUpdate) {
      if (t.scope === 'project' && t.projectDir) candidateDirs.add(path.resolve(t.projectDir));
    }
    if (projectDir) candidateDirs.add(path.resolve(projectDir));

    for (const dir of candidateDirs) {
      if (!hasAuditDataset(dir)) continue;
      if (!opts.json) {
        out('');
        out(c.limeBold(`▸ Regerando audit/latest/report.html em ${dir} (${latest.tag})…`));
      }
      const rbArgs = ['rebuild', '--project', dir];
      if (opts.dryRun) rbArgs.push('--dry-run');
      if (opts.skipValidate) rbArgs.push('--skip-validate');
      const rbRes = runTagInstall({ tag: latest.tag, installArgs: rbArgs });
      if (!rbRes.ok) {
        throw new CliError(`Falha ao regerar report.html em "${dir}" (exit ${rbRes.status}).`, rbRes.status || 1);
      }
      rebuilt.push({ projectDir: dir, reportPath: path.join(dir, 'audit', 'latest', 'report.html') });
    }
  }

  if (opts.json) {
    out(JSON.stringify({ ...payload, updated, rebuilt }, null, 2));
    return 0;
  }

  out('');
  const suffix = rebuilt.length > 0 ? ` · ${rebuilt.length} relatório(s) regerado(s)` : '';
  out(renderDoneBar(`Atualização concluída (${latest.tag}${suffix})`));
  return 0;
}

function cmdRebuild(meta, opts) {
  const projectDir = opts.project || process.cwd();
  const res = rebuildProjectReport({
    projectDir,
    input: opts.input,
    output: opts.output,
    board: opts.board,
    skipValidate: opts.skipValidate,
    dryRun: opts.dryRun,
  });

  if (!res.rebuilt && res.reason === 'not-found') {
    throw new CliError(
      `Dataset não encontrado em "${res.inputPath}". Rode /full-project-audit primeiro ou informe --input <audit-data.json>.`,
      1,
    );
  }

  if (opts.json) {
    out(JSON.stringify({ ok: true, version: meta.pkg.version, ...res }, null, 2));
    return 0;
  }

  out(renderBanner(meta.pkg.version, 'rebuild — regerar relatório com o template atual'));
  out('');
  out(rail(`${c.white('Dataset:')}   ${c.ink(res.inputPath)}`));
  out(rail(`${c.white('Board:')}     ${res.boardPath ? c.ink(res.boardPath) : c.muted('não encontrado (opcional)')}`));
  out(rail(`${c.white('Saída:')}     ${c.limeBold(res.outputPath)}`));
  if (res.dryRun) {
    out(railEnd(c.dim(`Dry-run — nenhuma gravação realizada (${res.pythonVersion})`)));
    out('');
    out(renderDoneBar('Dry-run de rebuild concluído'));
    return 0;
  }
  const kb = res.bytes.toLocaleString('pt-BR');
  out(railEnd(c.dim(`Tamanho: ${kb} bytes · ${res.pythonVersion} · validação ${res.validation.skipped ? 'pulada' : 'OK'}`)));
  out('');
  out(renderDoneBar(`Relatório atualizado com template v${meta.pkg.version} — abra com: audit-kit serve`));
  return 0;
}

async function cmdServe(meta, opts) {
  const projectDir = opts.project || process.cwd();
  const host = opts.host || DEFAULT_HOST;
  const preferredPort = opts.port || DEFAULT_PORT;
  const strictPort = Boolean(opts.port);
  const target = resolveReportTarget({ projectDir, file: opts.file });
  const srv = await createReportServer({
    rootDir: target.rootDir,
    entryFile: target.entryFile,
    host,
    port: preferredPort,
    strictPort,
  });

  if (opts.json) {
    out(JSON.stringify({ url: srv.url, host: srv.host, port: srv.port, file: target.filePath }));
  } else {
    out(renderBanner(meta.pkg.version, 'serve — dashboard local de auditoria'));
    out('');
    out(rail(`${c.white('URL local:')}  ${c.limeBold(srv.url)}`));
    out(rail(`${c.white('Arquivo:')}    ${c.ink(target.filePath)}`));
    out(rail(`${c.white('Escuta:')}     ${c.muted(`${srv.host}:${srv.port} (somente loopback local)`)}`));
    out(railEnd(c.dim('Cache-Control: no-store · Pressione Ctrl+C para encerrar')));
  }

  if (opts.open) {
    openInBrowser(srv.url);
  }

  await new Promise((resolve) => {
    const shutdown = () => {
      srv.close().then(() => {
        if (!opts.json) { out(''); out(c.muted('Servidor local encerrado.')); }
        resolve();
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });
  return 0;
}

async function cmdUninstall(meta, opts) {
  const homeDir = resolveHomeDir();
  const projectDir = opts.project || process.cwd();
  const interactive = !opts.yes;
  const prompt = interactive ? createPromptSession() : null;

  try {
    out(renderBanner(meta.pkg.version, 'uninstall — remoção limpa'));
    let scope = opts.scope;
    if (!scope || scope === 'auto') {
      if (interactive) {
        out(rail(`${c.limeBold('▸ [G] Global')}   ${c.muted(`→ ${homeDir}`)}`));
        out(rail(`  ${c.ink('[P] Projeto')}  ${c.muted(`→ ${projectDir}`)}`));
        scope = await prompt.askScope(opts.project ? 'project' : 'global');
      } else {
        scope = opts.project ? 'project' : 'global';
      }
    }

    if (interactive) {
      const ok = await prompt.askYesNo(`Remover apenas os artefatos gerenciados pelo audit-kit no escopo ${scope}?`, false);
      if (!ok) {
        out(c.yellow('Remoção cancelada — nada alterado.'));
        return 0;
      }
    }

    const res = executeUninstall({ scope, homeDir, projectDir, dryRun: opts.dryRun });
    out(rail(`${c.okBold('✓')} ${c.ink(`${res.removedSkills.length} pasta(s) de skill removida(s)`)}`));
    out(rail(`${c.okBold('✓')} ${c.ink(`${res.removedPersonas.length} arquivo(s) de persona removido(s)`)}`));
    if (res.agentsMdResult && res.agentsMdResult !== 'not-found') {
      out(rail(`${c.okBold('✓')} ${c.ink(`AGENTS.md atualizado (${res.agentsMdResult})`)}`));
    }
    if (res.openspecPreservedDir) {
      out(rail(c.muted(`Preservado (especificações do usuário): ${res.openspecPreservedDir}`)));
    }
    out(railEnd(c.dim(`Manifesto removido: ${res.manifestPath}`)));
    out(renderDoneBar(opts.dryRun ? 'Dry-run de desinstalação concluído' : 'Desinstalação limpa concluída'));
    return 0;
  } finally {
    if (prompt) prompt.close();
  }
}

async function main() {
  const meta = loadPackageMeta();
  const { cmd, opts } = parseArgs(process.argv);

  if (opts.version) {
    out(meta.pkg.version);
    return 0;
  }
  if (opts.help || cmd === 'help') {
    printHelp(meta.pkg.version);
    return 0;
  }

  if (cmd === 'list') return cmdList(meta, opts);
  if (cmd === 'install') return await cmdInstall(meta, opts);
  if (cmd === 'doctor') return await cmdDoctor(meta, opts);
  if (cmd === 'update') return await cmdUpdate(meta, opts);
  if (cmd === 'rebuild') return cmdRebuild(meta, opts);
  if (cmd === 'serve') return await cmdServe(meta, opts);
  if (cmd === 'uninstall') return await cmdUninstall(meta, opts);

  throw new CliError(`Comando desconhecido: "${cmd}". Use: install | list | doctor | update | rebuild | serve | uninstall`, 2);
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    if (e instanceof CancelledError) {
      out('');
      out(c.yellow('Operação cancelada — nada alterado.'));
      process.exit(130);
    }
    if (e instanceof CliError) {
      err(`${c.redBold('erro:')} ${c.red(e.message)}`);
      process.exit(e.exitCode);
    }
    err(`${c.redBold('erro inesperado:')} ${c.red(e?.stack || String(e))}`);
    process.exit(1);
  });
