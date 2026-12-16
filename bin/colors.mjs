// audit-kit — paleta ANSI zero-deps da família Spec Monitor Kit (#D4F53C limão).
// Suporta TrueColor (24-bit), fallback 256 cores, fallback 16 cores e respeita
// NO_COLOR, FORCE_COLOR e TERM=dumb.

const ANSI_RE = /\x1b\[[0-9;]*m/g;

export function detectColorLevel(env = process.env, isTTY = Boolean(process.stdout?.isTTY)) {
  if (env.FORCE_COLOR !== undefined) {
    const v = String(env.FORCE_COLOR).toLowerCase();
    if (v === '0' || v === 'false' || v === '') return 0;
    if (v === '3') return 3;
    if (v === '2') return 2;
    if (v === '1') return 1;
    return 3;
  }
  if (env.NO_COLOR !== undefined) return 0;
  if (env.TERM === 'dumb') return 0;
  if (!isTTY) return 0;

  const ct = String(env.COLORTERM || '').toLowerCase();
  if (ct.includes('truecolor') || ct.includes('24bit')) return 3;
  if (env.WT_SESSION || env.TERM_PROGRAM === 'iTerm.app' || env.TERM_PROGRAM === 'vscode' || env.TERM_PROGRAM === 'ghostty') {
    return 3;
  }
  const term = String(env.TERM || '').toLowerCase();
  if (term.includes('256color') || term.includes('kitty') || term.includes('wezterm')) return 2;
  return 1;
}

export function colorEnabled(env = process.env, isTTY = Boolean(process.stdout?.isTTY)) {
  return detectColorLevel(env, isTTY) > 0;
}

function styled(codes, reset = '\x1b[0m') {
  return (s) => {
    const str = String(s ?? '');
    if (!str) return str;
    const lvl = detectColorLevel();
    if (lvl === 0) return str;
    const open = lvl >= 3 ? codes.tc : lvl === 2 ? codes.c256 : codes.c16;
    return `${open}${str}${reset}`;
  };
}

// Paleta 1:1 com Monitor Limão (tokens.css) + severidades de auditoria
export const c = {
  // Marca: Monitor Limão (#D4F53C)
  lime: styled({ tc: '\x1b[38;2;212;245;60m', c256: '\x1b[38;5;190m', c16: '\x1b[92m' }, '\x1b[39m'),
  limeBold: styled({ tc: '\x1b[1;38;2;212;245;60m', c256: '\x1b[1;38;5;190m', c16: '\x1b[1;92m' }, '\x1b[22;39m'),
  limeBg: styled({ tc: '\x1b[1;38;2;16;18;10;48;2;212;245;60m', c256: '\x1b[1;30;48;5;190m', c16: '\x1b[1;30;102m' }, '\x1b[0m'),

  // Neutros
  bold: styled({ tc: '\x1b[1m', c256: '\x1b[1m', c16: '\x1b[1m' }, '\x1b[22m'),
  white: styled({ tc: '\x1b[1;38;2;244;245;239m', c256: '\x1b[1;97m', c16: '\x1b[1;97m' }, '\x1b[22;39m'),
  ink: styled({ tc: '\x1b[38;2;208;211;197m', c256: '\x1b[37m', c16: '\x1b[37m' }, '\x1b[39m'),
  muted: styled({ tc: '\x1b[38;2;156;159;145m', c256: '\x1b[38;5;247m', c16: '\x1b[90m' }, '\x1b[39m'),
  dim: styled({ tc: '\x1b[38;2;110;113;102m', c256: '\x1b[38;5;242m', c16: '\x1b[90m' }, '\x1b[39m'),

  // Semânticos
  ok: styled({ tc: '\x1b[38;2;74;222;128m', c256: '\x1b[38;5;78m', c16: '\x1b[92m' }, '\x1b[39m'),
  okBold: styled({ tc: '\x1b[1;38;2;74;222;128m', c256: '\x1b[1;38;5;78m', c16: '\x1b[1;92m' }, '\x1b[22;39m'),
  blue: styled({ tc: '\x1b[38;2;96;165;250m', c256: '\x1b[38;5;75m', c16: '\x1b[94m' }, '\x1b[39m'),
  blueBold: styled({ tc: '\x1b[1;38;2;96;165;250m', c256: '\x1b[1;38;5;75m', c16: '\x1b[1;94m' }, '\x1b[22;39m'),
  yellow: styled({ tc: '\x1b[38;2;250;204;21m', c256: '\x1b[38;5;220m', c16: '\x1b[93m' }, '\x1b[39m'),
  yellowBold: styled({ tc: '\x1b[1;38;2;250;204;21m', c256: '\x1b[1;38;5;220m', c16: '\x1b[1;93m' }, '\x1b[22;39m'),
  orange: styled({ tc: '\x1b[38;2;251;146;60m', c256: '\x1b[38;5;209m', c16: '\x1b[33m' }, '\x1b[39m'),
  red: styled({ tc: '\x1b[38;2;248;113;113m', c256: '\x1b[38;5;203m', c16: '\x1b[91m' }, '\x1b[39m'),
  redBold: styled({ tc: '\x1b[1;38;2;248;113;113m', c256: '\x1b[1;38;5;203m', c16: '\x1b[1;91m' }, '\x1b[22;39m'),
  purple: styled({ tc: '\x1b[38;2;192;132;252m', c256: '\x1b[38;5;177m', c16: '\x1b[95m' }, '\x1b[39m'),
  purpleBold: styled({ tc: '\x1b[1;38;2;192;132;252m', c256: '\x1b[1;38;5;177m', c16: '\x1b[1;95m' }, '\x1b[22;39m'),
};

export function stripAnsi(s) {
  return String(s ?? '').replace(ANSI_RE, '');
}

export function visibleLength(s) {
  return stripAnsi(s).length;
}

export function padVisible(s, width) {
  const str = String(s ?? '');
  const pad = Math.max(0, width - visibleLength(str));
  return str + ' '.repeat(pad);
}

// ------------------------------------------------------------ UI components

export function renderBanner(version = '0.1.13', subtitle = 'instalador do processo de auditoria 360°') {
  const width = 68;
  const top = c.lime(`┌${'─'.repeat(width)}┐`);
  const bot = c.lime(`└${'─'.repeat(width)}┘`);
  const line1 = `  ${c.limeBold('◆ AUDIT-KIT')} ${c.white(`v${version}`)}  ${c.dim('·')}  ${c.ink(subtitle)}`;
  const line2 = `    ${c.muted('Zero deps · Multi-harness · Dashboard + Kanban + OpenSpec')}`;
  return [
    top,
    `${c.lime('│')}${padVisible(line1, width)}${c.lime('│')}`,
    `${c.lime('│')}${padVisible(line2, width)}${c.lime('│')}`,
    bot,
  ].join('\n');
}

export function renderStep(index, total, title, detail = '') {
  const tag = c.limeBold(`[${index}/${total}]`);
  const extra = detail ? ` ${c.muted(detail)}` : '';
  return `\n${tag} ${c.white(title)}${extra}`;
}

export function rail(text) {
  return `${c.lime('│')} ${text}`;
}

export function railEnd(text) {
  return `${c.lime('└')} ${text}`;
}

export function renderProgress(done, total, width = 20) {
  const ratio = total > 0 ? Math.min(1, Math.max(0, done / total)) : 1;
  const filled = Math.round(ratio * width);
  const empty = Math.max(0, width - filled);
  return `${c.lime('█'.repeat(filled))}${c.dim('░'.repeat(empty))}`;
}

export function renderPriorityTag(priority) {
  const p = String(priority || '').toUpperCase();
  if (p === 'ESSENCIAL') return c.limeBold(padVisible(p, 12));
  if (p === 'ALTA') return c.yellowBold(padVisible(p, 12));
  if (p === 'EQUIPE') return c.blueBold(padVisible(p, 12));
  if (p === 'OPCIONAL') return c.purpleBold(padVisible(p, 12));
  if (p === 'EXPERIMENTAL') return c.orange(padVisible(p, 12));
  return c.muted(padVisible(p, 12));
}

export function renderDoneBar(message) {
  return `\n${c.limeBg(` ✓ ${message} `)}`;
}
