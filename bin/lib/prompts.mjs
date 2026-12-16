import readline from 'node:readline';
import { c, padVisible, rail, railEnd, renderPriorityTag } from '../colors.mjs';

export class CancelledError extends Error {
  constructor() {
    super('Operação cancelada pelo usuário.');
    this.name = 'CancelledError';
    this.exitCode = 130;
  }
}

export function createPromptSession({ stdin = process.stdin, stdout = process.stdout } = {}) {
  const isTTY = Boolean(stdin.isTTY && stdout.isTTY);
  let rl = null;
  let queuedLines = null;

  function ensureReadline() {
    if (!rl) {
      rl = readline.createInterface({ input: stdin, output: stdout, terminal: isTTY });
      rl.on('SIGINT', () => {
        rl.close();
        throw new CancelledError();
      });
    }
    return rl;
  }

  // For piped/non-TTY stdin, buffer lines once so sequential prompts don't race on EOF
  async function readLine(promptText) {
    if (!isTTY) {
      if (queuedLines === null) {
        queuedLines = await new Promise((resolve, reject) => {
          let buf = '';
          stdin.setEncoding('utf8');
          stdin.on('data', (chunk) => { buf += chunk; });
          stdin.on('end', () => resolve(buf.split(/\r?\n/)));
          stdin.on('error', reject);
        });
      }
      stdout.write(promptText);
      const line = queuedLines.length > 0 ? queuedLines.shift() : '';
      stdout.write(`${line}\n`);
      return line;
    }

    const iface = ensureReadline();
    return new Promise((resolve, reject) => {
      const onSigint = () => reject(new CancelledError());
      iface.once('SIGINT', onSigint);
      iface.question(promptText, (answer) => {
        iface.removeListener('SIGINT', onSigint);
        resolve(answer);
      });
    });
  }

  function close() {
    if (rl) {
      rl.close();
      rl = null;
    }
  }

  async function askYesNo(question, defaultYes = false) {
    const hint = defaultYes ? '[S/n]' : '[s/N]';
    while (true) {
      const raw = (await readLine(`${railEnd(c.yellowBold(`${question} ${hint}: `))}`)).trim().toLowerCase();
      if (!raw) return defaultYes;
      if (raw === 's' || raw === 'sim' || raw === 'y' || raw === 'yes') return true;
      if (raw === 'n' || raw === 'nao' || raw === 'não' || raw === 'no') return false;
      stdout.write(`${rail(c.orange('Responda s (sim) ou n (não).'))}\n`);
    }
  }

  async function askScope(defaultScope = 'global') {
    const hint = defaultScope === 'global' ? '[G/p]' : '[g/P]';
    while (true) {
      const raw = (await readLine(`${railEnd(c.yellowBold(`Escolha o escopo ${hint}: `))}`)).trim().toLowerCase();
      if (!raw) return defaultScope;
      if (raw === 'g' || raw === 'global') return 'global';
      if (raw === 'p' || raw === 'projeto' || raw === 'project') return 'project';
      stdout.write(`${rail(c.orange('Digite G (Global) ou P (Projeto).'))}\n`);
    }
  }

  async function askText(question, defaultValue = '') {
    const suffix = defaultValue ? ` ${c.dim(`[${defaultValue}]`)}` : '';
    const raw = (await readLine(`${railEnd(c.yellowBold(`${question}${suffix}: `))}`)).trim();
    return raw || defaultValue;
  }

  // Interactive multi-select: uses raw TTY cursor navigation when available,
  // or numbered toggle prompt when piped/non-TTY.
  async function askCatalog(items, initialSelectedSet) {
    const selected = new Set(initialSelectedSet);
    for (const it of items) {
      if (it.required) selected.add(it.id);
    }

    if (isTTY && typeof stdin.setRawMode === 'function') {
      // Close readline temporarily so raw keypresses don't collide
      close();
      return runRawMultiSelect(items, selected, stdin, stdout);
    }

    // Fallback readline mode (piped input or non-raw terminal)
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const on = selected.has(it.id);
      const box = it.required
        ? c.limeBold('[x]')
        : on
          ? (it.kind === 'openspec' ? c.purpleBold('[x]') : c.limeBold('[x]'))
          : c.dim('[ ]');
      const idx = c.dim(String(i + 1).padStart(2, ' ') + ')');
      const idCol = padVisible(on ? c.white(it.id) : c.muted(it.id), 34);
      const prio = renderPriorityTag(it.priority);
      const lock = it.required ? c.dim(' (obrigatória)') : '';
      stdout.write(`${rail(`${idx} ${box} ${idCol} ${prio} ${c.muted(it.desc)}${lock}`)}\n`);
    }

    const answer = (await readLine(
      `${railEnd(c.yellowBold('Alternar itens (números/IDs separados por vírgula, "all", "defaults" ou Enter para confirmar): '))}`
    )).trim();

    if (answer) {
      const lower = answer.toLowerCase();
      if (lower === 'all' || lower === 'todos') {
        for (const it of items) selected.add(it.id);
      } else if (lower === 'defaults' || lower === 'padrao' || lower === 'padrão') {
        selected.clear();
        for (const it of items) if (it.default || it.required) selected.add(it.id);
      } else {
        for (const token of answer.split(/[\s,]+/).filter(Boolean)) {
          const num = Number(token);
          const match = Number.isInteger(num) && num >= 1 && num <= items.length
            ? items[num - 1]
            : items.find((x) => x.id === token);
          if (!match || match.required) continue;
          if (selected.has(match.id)) selected.delete(match.id);
          else selected.add(match.id);
        }
      }
    }
    return selected;
  }

  return { isTTY, askYesNo, askScope, askText, askCatalog, close };
}

function runRawMultiSelect(items, selected, stdin, stdout) {
  return new Promise((resolve, reject) => {
    let cursor = 0;
    let renderedLines = 0;

    function render() {
      if (renderedLines > 0) {
        stdout.write(`\x1b[${renderedLines}A\x1b[J`);
      }
      const lines = [];
      lines.push(rail(c.dim('↑/↓ mover · Espaço marcar · a todos · d padrões · Enter confirmar · Ctrl+C cancelar')));
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const active = i === cursor;
        const on = selected.has(it.id);
        const ptr = active ? c.limeBold('▸') : ' ';
        const box = it.required
          ? c.limeBold('[x]')
          : on
            ? (it.kind === 'openspec' ? c.purpleBold('[x]') : c.limeBold('[x]'))
            : c.dim('[ ]');
        const idCol = padVisible(active ? c.limeBold(it.id) : on ? c.white(it.id) : c.muted(it.id), 34);
        const prio = renderPriorityTag(it.priority);
        const lock = it.required ? c.dim(' [fixa]') : '';
        lines.push(rail(`${ptr} ${box} ${idCol} ${prio} ${c.muted(it.desc)}${lock}`));
      }
      lines.push(railEnd(c.lime(`${selected.size}/${items.length} selecionados`)));
      renderedLines = lines.length;
      stdout.write(lines.join('\n') + '\n');
    }

    readline.emitKeypressEvents(stdin);
    const prevRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();

    function cleanup() {
      stdin.removeListener('keypress', onKey);
      if (typeof stdin.setRawMode === 'function') stdin.setRawMode(Boolean(prevRaw));
      stdin.pause();
    }

    function onKey(_str, key) {
      if (!key) return;
      if (key.ctrl && key.name === 'c') {
        cleanup();
        reject(new CancelledError());
        return;
      }
      if (key.name === 'up' || key.name === 'k') {
        cursor = (cursor - 1 + items.length) % items.length;
        render();
      } else if (key.name === 'down' || key.name === 'j') {
        cursor = (cursor + 1) % items.length;
        render();
      } else if (key.name === 'space') {
        const it = items[cursor];
        if (!it.required) {
          if (selected.has(it.id)) selected.delete(it.id);
          else selected.add(it.id);
          render();
        }
      } else if (key.name === 'a') {
        const allOn = items.every((it) => selected.has(it.id));
        if (allOn) {
          selected.clear();
          for (const it of items) if (it.required) selected.add(it.id);
        } else {
          for (const it of items) selected.add(it.id);
        }
        render();
      } else if (key.name === 'd') {
        selected.clear();
        for (const it of items) if (it.default || it.required) selected.add(it.id);
        render();
      } else if (key.name === 'return' || key.name === 'enter') {
        cleanup();
        resolve(selected);
      }
    }

    stdin.on('keypress', onKey);
    render();
  });
}
