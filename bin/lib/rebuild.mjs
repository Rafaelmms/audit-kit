// Regenera audit/latest/report.html a partir de audit/latest/audit-data.json usando o template atual do audit-kit.
// Zero deps, cross-platform (Linux / macOS / Windows com PYTHONUTF8=1).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliError, findPython } from './engine.mjs';
import { exists } from './fs-utils.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_SKILL_DIR = path.join(PACKAGE_ROOT, 'core', 'skills', 'full-project-audit');

const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

export function resolveRebuildPaths({ projectDir = process.cwd(), input = null, output = null, board = null } = {}) {
  const base = path.resolve(projectDir);
  const inputPath = input ? path.resolve(input) : path.join(base, 'audit', 'latest', 'audit-data.json');
  const outputPath = output ? path.resolve(output) : path.join(path.dirname(inputPath), 'report.html');
  let boardPath = null;
  if (board) {
    boardPath = path.resolve(board);
  } else {
    const defaultBoard = path.join(base, 'audit', 'work', 'correction-board.json');
    if (isFile(defaultBoard)) boardPath = defaultBoard;
  }
  return { projectDir: base, inputPath, outputPath, boardPath };
}

export function hasAuditDataset(projectDir = process.cwd()) {
  const { inputPath } = resolveRebuildPaths({ projectDir });
  return isFile(inputPath);
}

export function rebuildProjectReport({
  projectDir = process.cwd(),
  input = null,
  output = null,
  board = null,
  skillDir = DEFAULT_SKILL_DIR,
  skipValidate = false,
  dryRun = false,
} = {}) {
  const paths = resolveRebuildPaths({ projectDir, input, output, board });
  if (!isFile(paths.inputPath)) {
    return { rebuilt: false, reason: 'not-found', ...paths };
  }
  if (board && !isFile(paths.boardPath)) {
    throw new CliError(`Arquivo de board informado não encontrado: "${paths.boardPath}".`, 1);
  }

  const py = findPython();
  if (!py) {
    throw new CliError('Python 3 não encontrado no PATH (exigido para regerar report.html).', 1);
  }

  const genScript = path.join(skillDir, 'scripts', 'generate-report.py');
  const valScript = path.join(skillDir, 'scripts', 'validate-report.py');
  if (!exists(genScript)) {
    throw new CliError(`Script gerador não encontrado em "${genScript}".`, 1);
  }

  if (dryRun) {
    return {
      rebuilt: true,
      dryRun: true,
      pythonVersion: py.version,
      ...paths,
    };
  }

  const pyEnv = { ...process.env, PYTHONUTF8: '1' };

  let validation = { skipped: Boolean(skipValidate), ok: true, output: '' };
  if (!skipValidate && exists(valScript)) {
    const vRes = spawnSync(py.bin, [...py.prefixArgs, valScript, '--input', paths.inputPath], {
      encoding: 'utf8',
      env: pyEnv,
    });
    const vOut = (vRes.stdout || vRes.stderr || '').trim();
    if (vRes.status !== 0) {
      throw new CliError(`Validação do audit-data.json falhou antes de regerar o HTML:\n${vOut}`, 1);
    }
    validation = { skipped: false, ok: true, output: vOut };
  }

  const genArgs = [...py.prefixArgs, genScript, '--input', paths.inputPath, '--output', paths.outputPath];
  if (paths.boardPath) genArgs.push('--board', paths.boardPath);

  const gRes = spawnSync(py.bin, genArgs, { encoding: 'utf8', env: pyEnv });
  const gOut = (gRes.stdout || gRes.stderr || '').trim();
  if (gRes.status !== 0) {
    throw new CliError(`Falha ao regerar report.html:\n${gOut}`, 1);
  }

  const bytes = isFile(paths.outputPath) ? fs.statSync(paths.outputPath).size : 0;
  return {
    rebuilt: true,
    dryRun: false,
    pythonVersion: py.version,
    validation,
    bytes,
    outputSummary: gOut,
    ...paths,
  };
}
