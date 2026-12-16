![audit-kit — Auditoria técnica 360° em 1 comando](assets/hero-banner.svg)

# audit-kit

**Auditoria técnica 360° instalável em qualquer ambiente com um único comando — skills, personas, dashboard interativo, Board Kanban e integração opcional com OpenSpec.**

![audit-kit: v0.1.10](assets/badge-versao.svg)
![install: npx](assets/badge-npx.svg)
![node: >= 18](assets/badge-node.svg)
![deps: zero](assets/badge-deps.svg)
![skills: 11 + openspec](assets/badge-skills.svg)

Instale sem clonar o repositório, direto pelo terminal interativo com a identidade visual da família **Spec Monitor Kit** (`#D4F53C` limão):

```bash
npx --yes github:Rafaelmms/audit-kit install
```

---

## 1. Como funciona — fluxo ponta a ponta

![Fluxo ponta a ponta do audit-kit em 6 etapas](assets/fluxo-auditoria.svg)

| Etapa | Comando / ação | O que acontece | Saída principal |
|---|---|---|---|
| **01 · Instalar** | `npx --yes github:Rafaelmms/audit-kit install` | Escolhe escopo (**Global** ou **Projeto**), seleciona skills do `catalog.json`, detecta harnesses, instala personas e (opcionalmente) o bundle OpenSpec | Skills + personas + self-test `PASS ✓` |
| **02 · Coordenar** | `/full-project-audit` | O **Maestro** inventaria stack, snapshot e define o plano de execução das trilhas aplicáveis | `stack-inventory.md`, plano de execução |
| **03 · Auditar** | **6 trilhas em paralelo** | Especialistas executam até 10 skills em **modo diagnóstico somente leitura** (`SEC`, `ARQ`, `ENG`, `INF`, `UX`, `STK`) | Achados brutos com evidência `arquivo:linha` |
| **04 · Revisar** | **Revisores independentes** | Confirmam evidências verificáveis, eliminam duplicidades por causa raiz e calibram severidades críticas/altas | `findings.json` validado |
| **05 · Consolidar** | `generate-report.py` + `validate-report.py` | Integra `audit-data.json`, valida schema e regras semânticas e gera o dashboard offline com Kanban | `audit/latest/report.html` + documentos |
| **06 · Agir (Gate Humano)** | **Você decide** | Prioriza no Board de Correções, anexa evidências e, **somente sob sua autorização**, converte achados em propostas OpenSpec | Correções rastreáveis (`openspec propose`) |

> **Regra do modo diagnóstico:** a auditoria é estritamente somente leitura sobre o código-fonte. Zero linhas alteradas, zero commits e zero propostas OpenSpec sem sua autorização explícita.

---

## 2. O que o `audit-kit` entrega

![Entregáveis do audit-kit](assets/entregas.svg)

- **Dashboard Interativo Offline (`audit/latest/report.html`):** Health Score (gauge), Quality Gate, radar de 15 dimensões, 23 seções navegáveis, drawer de evidências, exportação PDF e três temas (`Escuro`, `Claro` e `Pixel` — estética pixel-art escura, mesma identidade do Monitor do spec-driven-kit; troque pelo botão de tema ou via `?theme=pixel`) — arquivo único sem dependências externas.

<details>
<summary><strong>Screenshots do tema Pixel</strong></summary>

![Visão Geral — tema Pixel](assets/screenshots/monitor-pixel-visao-geral.png)
![Saúde Técnica — tema Pixel](assets/screenshots/monitor-pixel-saude-tecnica.png)
![Segundo parecer (IA) — tema Pixel](assets/screenshots/monitor-pixel-segundo-parecer.png)
![Board de Correções — tema Pixel](assets/screenshots/monitor-pixel-kanban.png)
![Comandos — tema Pixel](assets/screenshots/monitor-pixel-comandos.png)

</details>
- **Board de Correções (Kanban exclusivo):** 5 colunas (`Backlog` · `Prioridade Alta` · `Em andamento` · `Validação` · `Concluído`), busca/filtros, histórico auditável com confirmação de exclusão e importar/exportar estado JSON.
- **Artefatos versionáveis (`audit/latest/`):** `audit-data.json` e `findings.json` (JSON Schema), `remediation-plan.md`, `coverage.md`, `stack-inventory.md`, `architecture.md` e `report.md`.
- **Integração OpenSpec opcional (`--with-openspec`):** instala as 13 skills `openspec*`, prepara o projeto com `openspec init` e aplica a convenção `AGENTS.md` ligando achados aprovados a propostas especificadas.

---

## 3. Instalação interativa e não-interativa

![Terminal interativo do audit-kit](assets/terminal-installer.svg)

Pré-requisito: **Node >= 18** e **Python 3** (para o gerador/validador do relatório). Zero dependências npm de runtime.

### Modo interativo (recomendado)

```bash
npx --yes github:Rafaelmms/audit-kit install
```

O instalador colorido guia você passo a passo:
1. **Escopo:** `[G] Global` (`~/.codex`, `~/.claude`, `~/.agents`, `~/.config/devin`) ou `[P] Projeto` (`<repo>/.agents/skills`, `.claude/skills`, `.devin/skills`).
2. **Catálogo (`catalog.json`):** lista todas as skills disponíveis com prioridade, trilha e repositório de origem para você escolher o que instalar.
3. **Harnesses & Personas:** detecta os harnesses presentes no escopo escolhido e faz cópia idempotente + instala as 7 personas (`P01`–`P07`) e `modelos-personas.md`.
4. **OpenSpec (opcional):** oferece instalar as 13 skills `openspec*`, rodar `openspec init` e aplicar a convenção `AGENTS.md`.
5. **Self-test:** gera e valida o relatório de demonstração (`demo-audit.json`) para confirmar que o ambiente reproduz o processo completo.

### Modo não-interativo (CI / automação)

```bash
npx --yes github:Rafaelmms/audit-kit install \
  --scope project \
  --project /caminho/do/repo \
  --with-openspec \
  --yes
```

### Outros subcomandos

| Comando | O que faz |
|---|---|
| `audit-kit install` | Instala/atualiza skills, personas e módulo OpenSpec (global ou projeto) |
| `audit-kit list` | Imprime a tabela completa do `catalog.json` (skills, trilhas, origens e defaults) |
| `audit-kit doctor` | Audita a instalação atual, checa harnesses, Python, OpenSpec, self-test e avisa sobre novas releases |
| `audit-kit update` | Verifica novas releases no GitHub (`--check` só consulta), atualiza preservando o manifesto e regera `audit/latest/report.html` se existir |
| `audit-kit rebuild` | Regera `audit/latest/report.html` com o template mais recente a partir de `audit/latest/audit-data.json` sem reescanear |
| `audit-kit serve` | Sobe `audit/latest/report.html` em uma porta local livre em `127.0.0.1` (`--open` abre no navegador) |
| `audit-kit uninstall` | Remove de forma limpa apenas os artefatos gerenciados pelo `audit-kit` |

> Referência completa de comandos, variações `npx`, flags e variáveis de ambiente: **[docs/COMANDOS.md](docs/COMANDOS.md)** (também disponível na aba **Comandos** dentro do próprio dashboard `report.html`).

---

## 4. Trilhas, skills, personas e multi-harness

![6 trilhas, skills especialistas, personas e multi-harness](assets/trilhas-e-skills.svg)

| Trilha | Skills vendored no kit | Origem de referência |
|---|---|---|
| **Orquestração** | `full-project-audit` | `github:Rafaelmms/audit-kit` |
| **SEC · Segurança** | `security-audit`, `supply-chain-risk-auditor` | Cloudflare · Trail of Bits |
| **ARQ · Arquitetura** | `improve-codebase-architecture`, `tech-debt-audit` | Matt Pocock · ksimback |
| **ENG · Engenharia** | `code-review-and-quality`, `performance-optimization` | Addy Osmani |
| **INF · Infraestrutura** | `ci-cd-and-automation`, `observability-and-instrumentation` | Addy Osmani |
| **UX · Frontend/UX** | `accessibility-engineering` | Addy Osmani |
| **STK · Stack/Baseline** | `architect-playbook-audit`, `supply-chain-risk-auditor` | Codewalnut · Trail of Bits |
| **Equipe** | `personas` (P01–P07 + `modelos-personas.md`) | `github:Rafaelmms/audit-kit` |
| **OpenSpec (opcional)** | `openspec-bundle` (13 skills `openspec*` + templates) | Fission-AI OpenSpec |

---

## 5. Estrutura do repositório

```text
audit-kit/
├── assets/            # SVGs vetoriais do README (família Spec Monitor Kit)
├── bin/               # CLI Node puro (zero deps) e paleta ANSI Monitor Limão
├── catalog.json       # Manifesto instalável (skills, personas e OpenSpec)
├── core/
│   ├── adapters/      # Mapa declarativo dos harnesses (codex, claude, agents, devin)
│   ├── openspec/      # 13 skills openspec* + templates de config.yaml e AGENTS.md
│   ├── personas/      # 7 personas (P01–P07) + modelos-personas.md
│   └── skills/        # 11 skills canônicas (fonte única da verdade)
├── docs/              # Documentação de identidade visual e manutenção
└── scripts/           # Gerador reproduzível dos assets SVG (npm run assets:gen)
```

---

## Licença

MIT — veja [LICENSE](LICENSE).
