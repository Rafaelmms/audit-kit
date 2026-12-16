# Referência de Comandos — Audit-Kit & `npx`

Guia completo de todos os comandos do **Audit-Kit**, execuções via `npx` direto do GitHub (sem instalar nada previamente), comandos de atualização/regeneração, servidor local, diagnóstico e fluxo no agente.

---

## 1. Instalação via `npx` (ou binário global)

```bash
# Assistente interativo (recomendado na primeira vez)
npx --yes github:Rafaelmms/audit-kit install

# Instalação global rápida (todos os harnesses detectados na máquina)
npx --yes github:Rafaelmms/audit-kit install --scope global --yes

# Instalação no projeto atual com OpenSpec (13 skills openspec* + config.yaml + AGENTS.md)
npx --yes github:Rafaelmms/audit-kit install --scope project --with-openspec --yes

# Instalação em um diretório alvo específico
npx --yes github:Rafaelmms/audit-kit install --scope project --project /caminho/do/repo --with-openspec --yes

# Instalação seletiva (subconjunto de skills, sem personas)
npx --yes github:Rafaelmms/audit-kit install --scope project --skills security-audit,tech-debt-audit --no-personas --yes

# Simular sem gravar arquivos (dry-run)
npx --yes github:Rafaelmms/audit-kit install --scope project --dry-run --yes

# Fixar uma tag específica via npx (evita cache antigo)
npx --yes github:Rafaelmms/audit-kit#v0.1.13 install --scope global --yes
```

### Instalação global opcional do CLI (`audit-kit` direto no PATH)

```bash
npm i -g github:Rafaelmms/audit-kit
```

Após instalar globalmente, você pode trocar `npx --yes github:Rafaelmms/audit-kit` por apenas `audit-kit` em qualquer comando abaixo.

---

## 2. Atualização (`update`) e Regeneração (`rebuild`)

```bash
# Verificar se existe nova release publicada no GitHub (não altera nada)
npx --yes github:Rafaelmms/audit-kit update --check

# Atualizar preservando manifesto (escopo, skills, harnesses, personas, OpenSpec)
# e regerar automaticamente audit/latest/report.html se audit-data.json existir
npx --yes github:Rafaelmms/audit-kit update

# Atualizar sem confirmação interativa
npx --yes github:Rafaelmms/audit-kit update --yes

# Atualizar um projeto específico pulando a regeneração automática do HTML
npx --yes github:Rafaelmms/audit-kit update --scope project --project /caminho/do/repo --no-rebuild --yes

# Verificar updates em formato JSON (CI / scripts)
npx --yes github:Rafaelmms/audit-kit update --check --json
```

### Regerar `report.html` sob demanda (sem rodar o scan novamente)

```bash
# Regera audit/latest/report.html usando o template mais recente do kit
npx --yes github:Rafaelmms/audit-kit rebuild

# Regerar relatório de outro repositório
npx --yes github:Rafaelmms/audit-kit rebuild --project /caminho/do/repo

# Informar caminhos explícitos
npx --yes github:Rafaelmms/audit-kit rebuild \
  --input audit/latest/audit-data.json \
  --output audit/latest/report.html \
  --board audit/work/correction-board.json

# Simular rebuild sem gravar (dry-run)
npx --yes github:Rafaelmms/audit-kit rebuild --dry-run
```

---

## 3. Servidor Local do Dashboard (`serve`)

Servidor HTTP estático zero-deps restrito a **`127.0.0.1`** (nunca expõe em `0.0.0.0`), com escolha automática de porta livre a partir da `8891`, `Cache-Control: no-store` e proteção contra path traversal.

```bash
# Sobe em porta livre local e abre no navegador padrão
npx --yes github:Rafaelmms/audit-kit serve --open

# Sobe sem abrir o navegador automaticamente
npx --yes github:Rafaelmms/audit-kit serve

# Escolher porta fixa ou projeto específico
npx --yes github:Rafaelmms/audit-kit serve --project /caminho/do/repo --port 8891

# Servir um report.html específico (ex.: rodada no histórico)
npx --yes github:Rafaelmms/audit-kit serve --file audit/history/<audit-id>/report.html

# Fallback manual com Python (sem npx)
python3 -m http.server 8891 --bind 127.0.0.1 --directory audit/latest
```

---

## 4. Diagnóstico (`doctor`), Catálogo (`list`) e Remoção (`uninstall`)

```bash
# Audita instalação, harnesses, Python 3, OpenSpec, self-test e checa updates no GitHub
npx --yes github:Rafaelmms/audit-kit doctor

# Audita projeto específico
npx --yes github:Rafaelmms/audit-kit doctor --scope project --project /caminho/do/repo

# Modo offline (pula consulta à API do GitHub)
npx --yes github:Rafaelmms/audit-kit doctor --offline

# Saída JSON
npx --yes github:Rafaelmms/audit-kit doctor --json

# Listar as 13 entradas do catálogo (skills, personas e OpenSpec)
npx --yes github:Rafaelmms/audit-kit list
npx --yes github:Rafaelmms/audit-kit list --json

# Remover de forma limpa apenas artefatos gerenciados pelo manifesto (preserva openspec/)
npx --yes github:Rafaelmms/audit-kit uninstall --scope project
npx --yes github:Rafaelmms/audit-kit uninstall --scope global --dry-run --yes
```

---

## 5. Comandos no Agente & Scripts Python

```bash
# No agente (Codex, Claude, Devin, Agents) — dispara auditoria 360° em modo diagnóstico
/full-project-audit

# Validar dataset canônico manualmente
python3 ~/.agents/skills/full-project-audit/scripts/validate-report.py \
  --input audit/latest/audit-data.json

# Gerar HTML manualmente via Python
python3 ~/.agents/skills/full-project-audit/scripts/generate-report.py \
  --input audit/latest/audit-data.json \
  --output audit/latest/report.html \
  --board audit/work/correction-board.json

# Instalar CLI OpenSpec global (opcional, para criar propostas após aprovação humana)
npm install -g @fission-ai/openspec

# No agente (após aprovação humana das melhorias)
/opsx:propose
```

---

## 6. Referência de Flags e Variáveis de Ambiente

| Flag / Variável | Comandos | Descrição |
|---|---|---|
| `--scope <global\|project\|all>` | `install` · `doctor` · `update` · `uninstall` | Define o escopo sem perguntar interativamente. |
| `--project <dir>` | todos | Diretório do repositório alvo (padrão: diretório atual). |
| `--skills <a,b,c>` | `install` | Seleciona subconjunto de skills (inclui sempre `full-project-audit`). |
| `--all` / `--with-openspec` / `--no-openspec` | `install` | Controla instalação das 13 skills `openspec*`, `config.yaml` e bloco no `AGENTS.md`. |
| `--no-personas` / `--force` | `install` | Pula personas ou sobrescreve `modelos-personas.md` mesmo customizado. |
| `--harnesses <a,b>` | `install` | Força harnesses específicos (`codex`, `claude`, `agents`, `devin`). |
| `--yes` / `--dry-run` / `--skip-selftest` | `install` · `update` · `uninstall` | Modo não-interativo, simulação sem gravação ou pular self-test Python. |
| `--check` / `--no-rebuild` | `update` | Apenas consulta nova release ou pula o auto-rebuild de `audit/latest/report.html`. |
| `--input` / `--output` / `--board` / `--skip-validate` | `rebuild` | Caminhos explícitos do dataset, HTML e Kanban ou pular `validate-report.py`. |
| `--port <num>` / `--host <ip>` / `--file <path>` / `--open` | `serve` | Porta fixa, host loopback (`127.0.0.1`), arquivo alvo e abertura no navegador. |
| `--offline` / `--json` | `doctor` · `list` · `update` · `rebuild` · `serve` | Pula consulta de rede ou retorna JSON estruturado. |
| `AUDIT_KIT_HOME` | todos | Sobrescreve o diretório home detectado. |
| `AUDIT_KIT_NO_UPDATE_CHECK=1` | `doctor` | Desabilita a checagem de nova release no GitHub. |
| `NO_COLOR` / `FORCE_COLOR` | todos | Desativa ou força cores ANSI no terminal. |
