import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'assets');
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
fs.mkdirSync(OUT_DIR, { recursive: true });

// Spec Monitor Kit — Monitor Limão signature palette
const C = {
  bg: '#000000',
  bgSoft: '#0B0C09',
  panel: '#0F100C',
  raised: '#151611',
  surface: '#1A1B16',
  pill: '#141414',
  grid: '#141414',
  border: '#262626',
  borderStrong: '#3A3A3A',
  lime: '#D4F53C',
  limeInk: '#10120A',
  limeDark: '#4D6B00',
  ink: '#F4F5EF',
  ink2: '#D0D3C5',
  muted: '#9C9F91',
  dim: '#6E7166',
  ok: '#4ADE80',
  blue: '#60A5FA',
  yellow: '#FACC15',
  orange: '#FB923C',
  red: '#F87171',
  purple: '#C084FC',
};

const MONO = "ui-monospace,'JetBrains Mono',SFMono-Regular,Menlo,Consolas,monospace";

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 5x7 crisp pixel bitmap font (uppercase + digits + punctuation)
const FONT = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01110','10001','10000','10000','10000','10001','01110'],
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01110','10001','10000','10111','10001','10001','01110'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['01110','00100','00100','00100','00100','00100','01110'],
  J: ['00111','00010','00010','00010','10010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'],
  L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'],
  N: ['10001','11001','10101','10011','10001','10001','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'],
  P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'],
  T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'],
  V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','11011','10001'],
  X: ['10001','10001','01010','00100','01010','10001','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'],
  Z: ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','11110','10001','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  ':': ['00000','00100','00100','00000','00100','00100','00000'],
  '.': ['00000','00000','00000','00000','00000','01100','01100'],
  '+': ['00000','00100','00100','11111','00100','00100','00000'],
  '/': ['00001','00010','00010','00100','01000','01000','10000'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000'],
};

function normalizeChar(ch) {
  return ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function pixelText(text, x0, y0, px = 5, fill = C.lime) {
  const rects = [];
  let cx = x0;
  for (const rawCh of text) {
    const ch = normalizeChar(rawCh);
    const glyph = FONT[ch] || FONT[' '];
    for (let r = 0; r < glyph.length; r++) {
      let c = 0;
      while (c < 5) {
        if (glyph[r][c] === '1') {
          let run = 1;
          while (c + run < 5 && glyph[r][c + run] === '1') run++;
          rects.push(`<rect x="${cx + c * px}" y="${y0 + r * px}" width="${run * px}" height="${px}"/>`);
          c += run;
        } else {
          c++;
        }
      }
    }
    cx += (ch === ' ' ? 4 : 6) * px;
  }
  return `<g fill="${fill}">${rects.join('')}</g>`;
}

// Chamfered pixel polygon matching spec-driven-kit
function chamferPoints(x, y, w, h, cut = 4) {
  return [
    `${x + cut},${y}`,
    `${x + w - cut},${y}`,
    `${x + w - cut},${y + cut}`,
    `${x + w},${y + cut}`,
    `${x + w},${y + h - cut}`,
    `${x + w - cut},${y + h - cut}`,
    `${x + w - cut},${y + h}`,
    `${x + cut},${y + h}`,
    `${x + cut},${y + h - cut}`,
    `${x},${y + h - cut}`,
    `${x},${y + cut}`,
    `${x + cut},${y + cut}`,
  ].join(' ');
}

function card(x, y, w, h, { stroke = C.borderStrong, fill = C.bg, strokeWidth = 3, shadow = true, cut = 4 } = {}) {
  const out = [];
  if (shadow) {
    out.push(`<polygon points="${chamferPoints(x + 8, y + 8, w, h, cut)}" fill="url(#dither)"/>`);
  }
  out.push(`<polygon points="${chamferPoints(x, y, w, h, cut)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="miter"/>`);
  return out.join('');
}

function pill(x, y, w, h, text, { bg = C.pill, fg = C.lime, stroke = null, fontSize = 12, bold = true } = {}) {
  const border = stroke ? ` stroke="${stroke}" stroke-width="2"` : '';
  const weight = bold ? '700' : '400';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}"${border}/><text x="${x + 10}" y="${y + Math.round(h / 2) + 4}" font-family="${MONO}" font-size="${fontSize}" font-weight="${weight}" fill="${fg}">${esc(text)}</text>`;
}

function pillCenter(x, y, w, h, text, { bg = C.pill, fg = C.lime, stroke = null, fontSize = 12, bold = true } = {}) {
  const border = stroke ? ` stroke="${stroke}" stroke-width="2"` : '';
  const weight = bold ? '700' : '400';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}"${border}/><text x="${x + Math.round(w / 2)}" y="${y + Math.round(h / 2) + 4}" text-anchor="middle" font-family="${MONO}" font-size="${fontSize}" font-weight="${weight}" fill="${fg}">${esc(text)}</text>`;
}

function arrowRight(x, y, len = 36, color = C.lime) {
  return `<g fill="${color}"><rect x="${x}" y="${y - 2}" width="${len - 8}" height="4"/><rect x="${x + len - 12}" y="${y - 10}" width="4" height="20"/><rect x="${x + len - 8}" y="${y - 6}" width="4" height="12"/><rect x="${x + len - 4}" y="${y - 2}" width="4" height="4"/></g>`;
}

function arrowDown(x, y, len = 32, color = C.lime) {
  return `<g fill="${color}"><rect x="${x - 2}" y="${y}" width="4" height="${len - 8}"/><rect x="${x - 10}" y="${y + len - 12}" width="20" height="4"/><rect x="${x - 6}" y="${y + len - 8}" width="12" height="4"/><rect x="${x - 2}" y="${y + len - 4}" width="4" height="4"/></g>`;
}

function txt(x, y, content, { size = 14, fill = C.ink, bold = false, anchor = 'start' } = {}) {
  const a = anchor !== 'start' ? ` text-anchor="${anchor}"` : '';
  return `<text x="${x}" y="${y}"${a} font-family="${MONO}" font-size="${size}" font-weight="${bold ? '700' : '400'}" fill="${fill}">${esc(content)}</text>`;
}

function svgDoc(w, h, ariaLabel, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" role="img" aria-label="${esc(ariaLabel)}"><title>${esc(ariaLabel)}</title><defs><pattern id="dither" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#3a3a3a"/><rect x="2" y="2" width="2" height="2" fill="#3a3a3a"/></pattern><pattern id="grade" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#141414"/></pattern></defs><rect width="${w}" height="${h}" fill="#000"/><rect width="${w}" height="${h}" fill="url(#grade)"/>${body}</svg>`;
}

// Pixel radar/shield emblem for audit-kit (10x10 grid * px)
function pixelEmblem(x0, y0, px = 6) {
  const pattern = [
    '0011111100',
    '0110000110',
    '1100110011',
    '1001001001',
    '1010110101',
    '1010110101',
    '1001001001',
    '1100110011',
    '0110000110',
    '0011111100',
  ];
  const rects = [];
  for (let r = 0; r < pattern.length; r++) {
    for (let c = 0; c < pattern[r].length; c++) {
      if (pattern[r][c] === '1') {
        const isCenter = r >= 4 && r <= 5 && c >= 4 && c <= 5;
        rects.push(`<rect x="${x0 + c * px}" y="${y0 + r * px}" width="${px}" height="${px}" fill="${isCenter ? C.ink : C.lime}"/>`);
      }
    }
  }
  return `<g>${rects.join('')}</g>`;
}

// ---------------------------------------------------------------------------
// 1. BADGES (exact crisp pixel style matching spec-driven-kit)
// ---------------------------------------------------------------------------
function makeBadge(file, label, value, color) {
  const lw = Math.round(label.length * 7.4 + 16);
  const vw = Math.round(value.length * 7.4 + 16);
  const w = lw + vw;
  const h = 20;
  const aria = `${label}: ${value}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 3}" height="${h + 3}" viewBox="0 0 ${w + 3} ${h + 3}" shape-rendering="crispEdges" role="img" aria-label="${esc(aria)}"><title>${esc(aria)}</title><rect x="3" y="3" width="${w}" height="${h}" fill="#3a3a3a"/><rect width="${w}" height="${h}" fill="#000"/><rect x="${lw}" width="${vw}" height="${h}" fill="${color}"/><rect x="0" y="0" width="${w}" height="2" fill="${color}"/><rect x="0" y="${h - 2}" width="${w}" height="2" fill="${color}"/><rect x="0" y="0" width="2" height="${h}" fill="${color}"/><text x="8" y="14" font-family="${MONO}" font-size="11" font-weight="700" fill="${C.ink}">${esc(label)}</text><text x="${lw + 8}" y="14" font-family="${MONO}" font-size="11" font-weight="700" fill="#000">${esc(value)}</text></svg>`;
  fs.writeFileSync(path.join(OUT_DIR, file), svg);
}

makeBadge('badge-versao.svg', 'audit-kit', `v${PKG_VERSION}`, C.lime);
makeBadge('badge-npx.svg', 'install', 'npx', C.lime);
makeBadge('badge-node.svg', 'node', '>= 18', C.ok);
makeBadge('badge-deps.svg', 'deps', 'zero', C.ok);
makeBadge('badge-skills.svg', 'skills', '11 + openspec', C.blue);

// ---------------------------------------------------------------------------
// 2. HERO BANNER (1280 x 380)
// ---------------------------------------------------------------------------
{
  const W = 1280, H = 380;
  const parts = [];

  // Top accent bar
  parts.push(`<rect x="0" y="0" width="${W}" height="6" fill="${C.lime}"/>`);

  // Emblem + Title
  parts.push(pixelEmblem(48, 42, 6));
  parts.push(pixelText('AUDIT-KIT', 132, 48, 6, C.lime));
  parts.push(pill(496, 52, 232, 28, 'SPEC MONITOR FAMILY · v0.1', { bg: C.pill, fg: C.lime, stroke: C.lime, fontSize: 12 }));

  // Subtitle
  parts.push(txt(132, 118, 'Auditoria técnica 360° em 1 comando — skills, personas, dashboard interativo, Kanban e OpenSpec.', { size: 16, fill: C.ink2 }));

  // Command bar (chamfered card)
  parts.push(card(48, 148, 1184, 68, { stroke: C.lime, fill: C.panel, strokeWidth: 3 }));
  parts.push(txt(72, 189, '$', { size: 20, fill: C.lime, bold: true }));
  parts.push(txt(98, 188, 'npx --yes github:Rafaelmms/audit-kit install', { size: 18, fill: C.ink, bold: true }));
  parts.push(pillCenter(856, 166, 128, 32, 'ZERO CLONE', { bg: C.lime, fg: C.limeInk, fontSize: 12 }));
  parts.push(pillCenter(996, 166, 212, 32, 'GLOBAL OU PROJETO', { bg: C.surface, fg: C.ink, stroke: C.borderStrong, fontSize: 12 }));

  // 4 Value Cards
  const kpis = [
    { num: '6 TRILHAS', label: 'SEC · ARQ · ENG · INF · UX · STK', accent: C.lime },
    { num: '15 DIMENSÕES', label: 'Health Score + Quality Gate', accent: C.ok },
    { num: '100% OFFLINE', label: 'report.html + Board Kanban', accent: C.blue },
    { num: '4 HARNESSES', label: 'Codex · Claude · Agents · Devin', accent: C.purple },
  ];
  const cw = 278, gap = 24;
  kpis.forEach((k, i) => {
    const x = 48 + i * (cw + gap);
    parts.push(card(x, 242, cw, 100, { stroke: C.borderStrong, fill: C.bg, strokeWidth: 3 }));
    parts.push(`<rect x="${x + 3}" y="245" width="${cw - 6}" height="4" fill="${k.accent}"/>`);
    parts.push(txt(x + 20, 286, k.num, { size: 20, fill: k.accent, bold: true }));
    parts.push(txt(x + 20, 316, k.label, { size: 12, fill: C.muted }));
  });

  fs.writeFileSync(
    path.join(OUT_DIR, 'hero-banner.svg'),
    svgDoc(W, H, 'audit-kit: auditoria técnica 360° em um comando via npx, identidade visual da família Spec Monitor Kit em limão #D4F53C sobre preto.', parts.join(''))
  );
}

// ---------------------------------------------------------------------------
// 3. TERMINAL INSTALLER MOCKUP (1200 x 760)
// ---------------------------------------------------------------------------
{
  const W = 1200, H = 760;
  const parts = [];

  parts.push(pixelText('TERMINAL INTERATIVO', 48, 34, 5, C.lime));
  parts.push(txt(48, 92, 'Paleta Spec Monitor Kit (TrueColor #D4F53C com fallback 256/16 cores + respeito a NO_COLOR).', { size: 15, fill: C.muted }));

  // Terminal window frame
  const tx = 48, ty = 118, tw = 1104, th = 602;
  parts.push(card(tx, ty, tw, th, { stroke: C.lime, fill: C.bgSoft, strokeWidth: 3 }));

  // Window titlebar
  parts.push(`<rect x="${tx + 3}" y="${ty + 3}" width="${tw - 6}" height="38" fill="${C.raised}"/>`);
  parts.push(`<rect x="${tx + 3}" y="${ty + 41}" width="${tw - 6}" height="2" fill="${C.border}"/>`);
  parts.push(`<rect x="${tx + 18}" y="${ty + 16}" width="12" height="12" fill="${C.red}"/>`);
  parts.push(`<rect x="${tx + 38}" y="${ty + 16}" width="12" height="12" fill="${C.yellow}"/>`);
  parts.push(`<rect x="${tx + 58}" y="${ty + 16}" width="12" height="12" fill="${C.ok}"/>`);
  parts.push(txt(tx + tw / 2, ty + 27, 'audit-kit — zsh — npx --yes github:Rafaelmms/audit-kit install', { size: 13, fill: C.muted, anchor: 'middle' }));
  parts.push(pill(tx + tw - 154, ty + 10, 138, 22, 'TRUECOLOR #D4F53C', { bg: C.bg, fg: C.lime, stroke: C.limeDark, fontSize: 10 }));

  // Terminal lines
  let y = ty + 72;
  const lx = tx + 28;
  const lh = 22;

  const line = (segments) => {
    let cx = lx;
    for (const [text, color = C.ink, bold = false] of segments) {
      parts.push(txt(cx, y, text, { size: 13.5, fill: color, bold }));
      cx += text.length * 8.15;
    }
    y += lh;
  };

  line([['$ ', C.lime, true], ['npx --yes github:Rafaelmms/audit-kit install', C.ink, true]]);
  y += 6;

  // Banner inside terminal
  parts.push(`<rect x="${lx}" y="${y - 14}" width="640" height="44" fill="${C.panel}" stroke="${C.lime}" stroke-width="2"/>`);
  parts.push(txt(lx + 14, y + 6, '◆  AUDIT-KIT', { size: 15, fill: C.lime, bold: true }));
  parts.push(txt(lx + 150, y + 6, `v${PKG_VERSION}  ·  instalador do processo de auditoria 360°`, { size: 13, fill: C.ink2 }));
  parts.push(txt(lx + 14, y + 22, '   Zero deps · Multi-harness · Dashboard + Kanban + OpenSpec', { size: 11.5, fill: C.muted }));
  y += 48;

  // Step 1
  line([['[1/5] ', C.lime, true], ['Escopo da instalação', C.ink, true]]);
  line([['│ ', C.lime], ['▸ ', C.lime, true], ['[G] Global   ', C.lime, true], ['→ ~/.codex · ~/.claude · ~/.agents · ~/.config/devin', C.muted]]);
  line([['│ ', C.lime], ['  ', C.dim], ['[P] Projeto  ', C.ink2], ['→ <repo>/.agents/skills · .claude/skills · .devin/skills', C.dim]]);
  line([['└ ', C.lime], ['Escolha [G/p]: ', C.yellow, true], ['G', C.lime, true], ['  ✓ escopo global selecionado', C.ok]]);
  y += 8;

  // Step 2
  line([['[2/5] ', C.lime, true], ['Catálogo de skills ', C.ink, true], ['(catalog.json · 13 itens — espaço marca, Enter confirma)', C.muted]]);
  line([['│ ', C.lime], ['[x] ', C.lime, true], ['full-project-audit          ', C.ink, true], ['ESSENCIAL  ', C.lime], ['orquestra auditoria 360° + monitor', C.muted]]);
  line([['│ ', C.lime], ['[x] ', C.lime, true], ['security-audit              ', C.ink], ['ESSENCIAL  ', C.lime], ['cloudflare · trilha SEC', C.muted]]);
  line([['│ ', C.lime], ['[x] ', C.lime, true], ['tech-debt-audit             ', C.ink], ['ESSENCIAL  ', C.lime], ['ksimback · trilhas ARQ/STK', C.muted]]);
  line([['│ ', C.lime], ['[x] ', C.lime, true], ['code-review + performance   ', C.ink], ['ESSENCIAL  ', C.lime], ['addyosmani · trilha ENG', C.muted]]);
  line([['│ ', C.lime], ['[x] ', C.lime, true], ['personas (7 papéis)         ', C.ink], ['EQUIPE     ', C.blue], ['maestro · revisores · devs · ux', C.muted]]);
  line([['│ ', C.lime], ['[x] ', C.purple, true], ['openspec-bundle             ', C.purple, true], ['OPCIONAL   ', C.purple], ['13 skills opsx-* + init + AGENTS.md', C.muted]]);
  y += 8;

  // Step 3
  line([['[3/5] ', C.lime, true], ['Harnesses detectados: ', C.ink, true], ['codex', C.ok, true], [' · ', C.dim], ['claude', C.ok, true], [' · ', C.dim], ['agents', C.ok, true], ['  (devin ausente, pulado)', C.dim]]);
  line([['│ ', C.lime], ['████████████████████ ', C.lime], ['11/11 skills → ~/.codex/skills  ~/.claude/skills  ~/.agents/skills ', C.ink2], ['ok', C.ok, true]]);
  line([['└ ', C.lime], ['✓ ', C.ok, true], ['7 personas instaladas em ~/.agents/personas', C.ink2]]);
  y += 8;

  // Step 4 & 5
  line([['[4/5] ', C.lime, true], ['OpenSpec: ', C.ink, true], ['13 skills opsx-* copiadas + convenção AGENTS.md aplicada ', C.purple], ['✓', C.ok, true]]);
  line([['[5/5] ', C.lime, true], ['Self-test: ', C.ink, true], ['generate-report.py (demo-audit.json) → validate-report.py ', C.ink2], ['PASS ✓', C.ok, true]]);
  y += 10;

  // Final highlight bar
  parts.push(`<rect x="${lx}" y="${y - 12}" width="${tw - 56}" height="34" fill="${C.lime}"/>`);
  parts.push(txt(lx + 16, y + 10, '✓ INSTALAÇÃO CONCLUÍDA — rode /full-project-audit no seu agente (ou audit-kit doctor)', { size: 13.5, fill: C.limeInk, bold: true }));

  fs.writeFileSync(
    path.join(OUT_DIR, 'terminal-installer.svg'),
    svgDoc(W, H, 'Mockup fiel do instalador de terminal colorido do audit-kit nas cores do Spec Monitor Kit (#D4F53C limão sobre fundo escuro).', parts.join(''))
  );
}

// ---------------------------------------------------------------------------
// 4. FLUXO DE AUDITORIA (1360 x 720)
// ---------------------------------------------------------------------------
{
  const W = 1360, H = 720;
  const parts = [];

  parts.push(pixelText('FLUXO PONTA A PONTA', 48, 34, 5, C.lime));
  parts.push(txt(48, 92, 'Do comando npx até o dashboard interativo, Board Kanban e propostas OpenSpec — com modo diagnóstico somente leitura.', { size: 15, fill: C.muted }));

  const stagesTop = [
    {
      num: '01',
      title: 'INSTALAR',
      cmd: 'npx github:Rafaelmms/audit-kit install',
      accent: C.lime,
      lines: ['Escolhe escopo Global ou Projeto', 'Seleciona catálogo + OpenSpec', 'Copia harnesses e roda self-test'],
      out: 'skills + personas + doctor ✓',
    },
    {
      num: '02',
      title: 'COORDENAR',
      cmd: '/full-project-audit',
      accent: C.blue,
      lines: ['Maestro inventaria stack e snapshot', 'Mapeia skills aplicáveis à stack', 'Define plano das 6 trilhas'],
      out: 'stack-inventory.md + plano',
    },
    {
      num: '03',
      title: 'AUDITAR (PARALELO)',
      cmd: '6 trilhas · 10 skills',
      accent: C.blue,
      lines: ['SEC · ARQ · ENG · INF · UX · STK', 'Especialistas rodam scanners/linters', 'Coletam evidências arquivo:linha'],
      out: 'findings brutos (read-only)',
    },
  ];

  const stagesBot = [
    {
      num: '04',
      title: 'REVISAR & VALIDAR',
      cmd: 'Revisores independentes',
      accent: C.yellow,
      lines: ['Confirmam evidências verificáveis', 'Deduplicam por causa raiz', 'Calibram críticos/altos em 2ª mão'],
      out: 'findings.json validado',
    },
    {
      num: '05',
      title: 'CONSOLIDAR',
      cmd: 'generate-report + validate',
      accent: C.ok,
      lines: ['Maestro gera audit-data.json', 'Valida schema + regras semânticas', 'Renderiza HTML único + Kanban'],
      out: 'audit/latest/report.html ✓',
    },
    {
      num: '06',
      title: 'AGIR (GATE HUMANO)',
      cmd: 'Kanban → openspec propose',
      accent: C.purple,
      lines: ['Você prioriza no Board de Correções', 'Registra evidências e aprovações', 'Dispara OpenSpec só sob comando'],
      out: 'correção rastreável e segura',
    },
  ];

  const cw = 392, ch = 204, gx = 44;

  // Row 1 (L → R)
  stagesTop.forEach((s, i) => {
    const x = 48 + i * (cw + gx);
    const y = 128;
    parts.push(card(x, y, cw, ch, { stroke: i === 0 ? C.lime : C.borderStrong, fill: C.bg, strokeWidth: 3 }));
    parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${cw - 6}" height="5" fill="${s.accent}"/>`);
    parts.push(pill(x + 18, y + 20, 44, 24, s.num, { bg: s.accent, fg: '#000', fontSize: 13 }));
    parts.push(txt(x + 74, y + 37, s.title, { size: 17, fill: C.ink, bold: true }));
    parts.push(txt(x + 18, y + 66, s.cmd, { size: 12.5, fill: s.accent, bold: true }));
    s.lines.forEach((ln, idx) => {
      parts.push(txt(x + 18, y + 96 + idx * 21, `· ${ln}`, { size: 12.5, fill: C.muted }));
    });
    parts.push(pill(x + 18, y + 160, cw - 36, 28, `→ ${s.out}`, { bg: C.pill, fg: s.accent, fontSize: 12 }));

    if (i < 2) {
      parts.push(arrowRight(x + cw + 4, y + ch / 2, gx - 8, C.lime));
    }
  });

  // Connector from Stage 03 down to Row 2 (looping neatly into Stage 04)
  const midY = 362;
  parts.push(`<rect x="${48 + 2 * (cw + gx) + cw / 2 - 2}" y="336" width="4" height="${midY - 336}" fill="${C.lime}"/>`);
  parts.push(`<rect x="${48 + cw / 2 - 2}" y="${midY}" width="${2 * (cw + gx) + 4}" height="4" fill="${C.lime}"/>`);
  parts.push(arrowDown(48 + cw / 2, midY, 34, C.lime));

  // Row 2 (L → R: 04 → 05 → 06)
  stagesBot.forEach((s, i) => {
    const x = 48 + i * (cw + gx);
    const y = 398;
    parts.push(card(x, y, cw, ch, { stroke: i === 2 ? C.purple : C.borderStrong, fill: C.bg, strokeWidth: 3 }));
    parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${cw - 6}" height="5" fill="${s.accent}"/>`);
    parts.push(pill(x + 18, y + 20, 44, 24, s.num, { bg: s.accent, fg: '#000', fontSize: 13 }));
    parts.push(txt(x + 74, y + 37, s.title, { size: 17, fill: C.ink, bold: true }));
    parts.push(txt(x + 18, y + 66, s.cmd, { size: 12.5, fill: s.accent, bold: true }));
    s.lines.forEach((ln, idx) => {
      parts.push(txt(x + 18, y + 96 + idx * 21, `· ${ln}`, { size: 12.5, fill: C.muted }));
    });
    parts.push(pill(x + 18, y + 160, cw - 36, 28, `→ ${s.out}`, { bg: C.pill, fg: s.accent, fontSize: 12 }));

    if (i < 2) {
      parts.push(arrowRight(x + cw + 4, y + ch / 2, gx - 8, C.lime));
    }
  });

  // Governance bar at bottom
  parts.push(card(48, 632, 1264, 54, { stroke: C.orange, fill: C.panel, strokeWidth: 3, shadow: false }));
  parts.push(pill(64, 646, 174, 26, 'MODO DIAGNÓSTICO', { bg: C.orange, fg: '#000', fontSize: 12 }));
  parts.push(txt(254, 663, '0 linhas de código alteradas na auditoria · nenhum commit, branch ou OpenSpec sem sua autorização explícita.', { size: 13.5, fill: C.ink2 }));

  fs.writeFileSync(
    path.join(OUT_DIR, 'fluxo-auditoria.svg'),
    svgDoc(W, H, 'Fluxo completo do audit-kit em 6 etapas: instalar via npx, coordenar com Maestro, auditar 6 trilhas em paralelo, revisar evidências, consolidar report.html e agir via Kanban e OpenSpec com gate humano.', parts.join(''))
  );
}

// ---------------------------------------------------------------------------
// 5. O QUE ELE ENTREGA (1320 x 650)
// ---------------------------------------------------------------------------
{
  const W = 1320, H = 650;
  const parts = [];

  parts.push(pixelText('O QUE O AUDIT-KIT ENTREGA', 48, 34, 5, C.lime));
  parts.push(txt(48, 92, 'Quatro blocos de entrega prontos para uso executivo, engenharia e rastreabilidade contínua — sem servidor externo.', { size: 15, fill: C.muted }));

  const items = [
    {
      tag: 'ENTREGA 01 · EXECUTIVO + TÉCNICO',
      title: 'Dashboard Interativo (report.html)',
      accent: C.lime,
      bullets: [
        'Health Score (gauge) + Quality Gate + Radar 15 dimensões',
        '23 seções navegáveis com filtros por severidade e trilha',
        'Drawer de evidências com arquivo:linha e prova sanitizada',
        'Exportação PDF + modo Dark/Light · arquivo único offline',
      ],
      footer: 'audit/latest/report.html  (validado por validate-report.py)',
    },
    {
      tag: 'ENTREGA 02 · GESTÃO DE CORREÇÕES',
      title: 'Board de Correções (Kanban)',
      accent: C.blue,
      bullets: [
        '5 colunas: Backlog · Prio. Alta · Andamento · Validação · Concluído',
        'Responsável confirmado/sugerido, esforço e dependências',
        'Anexo de evidências de execução + histórico auditável',
        'Exportar/importar estado JSON + confirmação de exclusão',
      ],
      footer: 'window.BOARD integrado · visão exclusiva sem poluição',
    },
    {
      tag: 'ENTREGA 03 · DADOS + RELATÓRIOS',
      title: 'Artefatos Versionáveis (audit/latest/)',
      accent: C.ok,
      bullets: [
        'audit-data.json e findings.json validados por JSON Schema',
        'remediation-plan.md com ondas de correção priorizadas',
        'coverage.md declarando skills concluídas, parciais e limites',
        'stack-inventory.md, architecture.md e report.md executivo',
      ],
      footer: 'comparável rodada a rodada em audit/history/',
    },
    {
      tag: 'ENTREGA 04 · MÓDULO OPCIONAL',
      title: 'Integração OpenSpec (--with-openspec)',
      accent: C.purple,
      bullets: [
        'Instala 13 skills opsx-* (propose, explore, apply, verify…)',
        'Executa openspec init no projeto alvo automaticamente',
        'Aplica convenção AGENTS.md para entregas e pendências',
        'Transforma achados aprovados em mudanças especificadas',
      ],
      footer: 'habilitável no wizard interativo ou via flag --with-openspec',
    },
  ];

  const cw = 596, ch = 236, gx = 32, gy = 30;
  items.forEach((it, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 48 + col * (cw + gx);
    const y = 128 + row * (ch + gy);

    parts.push(card(x, y, cw, ch, { stroke: idx === 0 ? C.lime : C.borderStrong, fill: C.bg, strokeWidth: 3 }));
    parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${cw - 6}" height="5" fill="${it.accent}"/>`);
    parts.push(pill(x + 20, y + 20, 290, 22, it.tag, { bg: C.pill, fg: it.accent, fontSize: 11 }));
    parts.push(txt(x + 20, y + 68, it.title, { size: 18, fill: C.ink, bold: true }));
    it.bullets.forEach((b, bi) => {
      parts.push(txt(x + 20, y + 98 + bi * 22, `▪ ${b}`, { size: 12.5, fill: C.muted }));
    });
    parts.push(pill(x + 20, y + 192, cw - 40, 28, it.footer, { bg: C.panel, fg: it.accent, stroke: C.border, fontSize: 12 }));
  });

  fs.writeFileSync(
    path.join(OUT_DIR, 'entregas.svg'),
    svgDoc(W, H, 'Entregáveis do audit-kit: dashboard interativo offline report.html, Board Kanban de 5 colunas, artefatos JSON/Markdown versionáveis e integração opcional OpenSpec.', parts.join(''))
  );
}

// ---------------------------------------------------------------------------
// 6. TRILHAS, SKILLS, PERSONAS & HARNESSES (1320 x 650)
// ---------------------------------------------------------------------------
{
  const W = 1320, H = 650;
  const parts = [];

  parts.push(pixelText('6 TRILHAS + MULTI-HARNESS', 48, 34, 5, C.lime));
  parts.push(txt(48, 92, 'Orquestrado pela skill-mãe full-project-audit com 10 skills especialistas, 7 personas e suporte a 4 harnesses.', { size: 15, fill: C.muted }));

  const tracks = [
    {
      code: 'SEC',
      name: 'Segurança',
      accent: C.red,
      skills: [
        ['security-audit', 'cloudflare · essencial'],
        ['supply-chain-risk-auditor', 'trailofbits · essencial'],
      ],
    },
    {
      code: 'ARQ',
      name: 'Arquitetura',
      accent: C.lime,
      skills: [
        ['improve-codebase-architecture', 'mattpocock · essencial'],
        ['tech-debt-audit', 'ksimback · essencial'],
      ],
    },
    {
      code: 'ENG',
      name: 'Engenharia',
      accent: C.blue,
      skills: [
        ['code-review-and-quality', 'addyosmani · essencial'],
        ['performance-optimization', 'addyosmani · essencial'],
      ],
    },
    {
      code: 'INF',
      name: 'Infraestrutura',
      accent: C.orange,
      skills: [
        ['ci-cd-and-automation', 'addyosmani · alta'],
        ['observability-and-instrumentation', 'addyosmani · alta'],
      ],
    },
    {
      code: 'UX',
      name: 'Frontend & UX',
      accent: C.purple,
      skills: [
        ['accessibility-engineering', 'addyosmani · WCAG 2.2 AA'],
      ],
    },
    {
      code: 'STK',
      name: 'Stack & Baseline',
      accent: C.ok,
      skills: [
        ['architect-playbook-audit', 'codewalnut · opcional'],
        ['supply-chain-risk-auditor', 'reutilizada de SEC'],
      ],
    },
  ];

  const cw = 392, ch = 152, gx = 24, gy = 24;
  tracks.forEach((t, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 48 + col * (cw + gx);
    const y = 128 + row * (ch + gy);

    parts.push(card(x, y, cw, ch, { stroke: C.borderStrong, fill: C.bg, strokeWidth: 3 }));
    parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${cw - 6}" height="5" fill="${t.accent}"/>`);
    parts.push(pillCenter(x + 16, y + 18, 52, 24, t.code, { bg: t.accent, fg: '#000', fontSize: 13 }));
    parts.push(txt(x + 80, y + 35, t.name, { size: 17, fill: C.ink, bold: true }));

    t.skills.forEach(([sk, meta], si) => {
      const sy = y + 66 + si * 40;
      parts.push(`<rect x="${x + 16}" y="${sy - 14}" width="${cw - 32}" height="34" fill="${C.panel}" stroke="${C.border}" stroke-width="1"/>`);
      parts.push(txt(x + 26, sy + 1, sk, { size: 12.5, fill: C.ink, bold: true }));
      parts.push(txt(x + 26, sy + 15, meta, { size: 11, fill: C.muted }));
    });
  });

  // Bottom bar: Personas + Harnesses + Escopo
  parts.push(card(48, 476, 600, 134, { stroke: C.lime, fill: C.panel, strokeWidth: 3 }));
  parts.push(pill(66, 492, 168, 24, '7 PERSONAS INCLUÍDAS', { bg: C.lime, fg: C.limeInk, fontSize: 11 }));
  parts.push(txt(66, 540, 'maestro · code-reviewer · qa-security-reviewer', { size: 13, fill: C.ink, bold: true }));
  parts.push(txt(66, 562, 'dev-backend · dev-frontend · ux-ui-designer · agente-mockup', { size: 12.5, fill: C.ink2 }));
  parts.push(txt(66, 590, 'Escopo automático: ~/.agents/personas ou <repo>/.agents/personas', { size: 11.5, fill: C.muted }));

  parts.push(card(672, 476, 600, 134, { stroke: C.blue, fill: C.panel, strokeWidth: 3 }));
  parts.push(pill(690, 492, 224, 24, 'MULTI-HARNESS · GLOBAL / PROJETO', { bg: C.blue, fg: '#000', fontSize: 11 }));
  parts.push(pillCenter(690, 528, 126, 30, 'Codex', { bg: C.bg, fg: C.lime, stroke: C.lime, fontSize: 13 }));
  parts.push(pillCenter(828, 528, 126, 30, 'Claude', { bg: C.bg, fg: C.ink, stroke: C.borderStrong, fontSize: 13 }));
  parts.push(pillCenter(966, 528, 126, 30, 'Agents', { bg: C.bg, fg: C.ink, stroke: C.borderStrong, fontSize: 13 }));
  parts.push(pillCenter(1104, 528, 148, 30, 'Devin CLI', { bg: C.bg, fg: C.ink, stroke: C.borderStrong, fontSize: 13 }));
  parts.push(txt(690, 590, 'Detecção automática + cópia idempotente + catalog.json interativo', { size: 11.5, fill: C.muted }));

  fs.writeFileSync(
    path.join(OUT_DIR, 'trilhas-e-skills.svg'),
    svgDoc(W, H, 'Arquitetura das 6 trilhas do audit-kit (SEC, ARQ, ENG, INF, UX, STK), suas 10 skills especialistas, 7 personas e detecção multi-harness (Codex, Claude, Agents, Devin).', parts.join(''))
  );
}

console.log('Generated assets in:', OUT_DIR);
console.log(fs.readdirSync(OUT_DIR).sort().join('\n'));
