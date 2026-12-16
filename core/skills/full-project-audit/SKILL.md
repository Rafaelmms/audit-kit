---
name: full-project-audit
description: "Auditoria técnica multidisciplinar de todo o projeto, sob demanda e em modo de diagnóstico."
---

# Full Project Audit — Auditoria Técnica 360°

Execute sob demanda, mediante solicitação explícita (`/full-project-audit`). O agente coordenador exerce o papel de **Maestro**: identifica a stack, seleciona as skills aplicáveis, distribui as análises para especialistas, consolida os resultados e entrega o relatório. O fluxo tem seis etapas:

1. **Solicitação** — o usuário aciona a auditoria sobre o repositório (frontend, backend, banco, infra).
2. **Coordenação** — o Maestro faz o reconhecimento e define o plano de execução.
3. **Execução das análises** — especialistas executam as skills de auditoria em paralelo, em seis trilhas.
4. **Revisão e validação** — revisores confirmam evidências, eliminam duplicidades e validam riscos e severidades.
5. **Consolidação** — o Maestro integra os resultados em `audit-data.json`, valida e gera os relatórios.
6. **Entregas e próximos passos** — relatório de auditoria, aprovação humana e, somente com autorização, propostas OpenSpec.

## Estrutura desta skill

| Pasta | Conteúdo |
|---|---|
| `references/` | `report-requirements.md` (contrato do relatório), `scoring-methodology.md` (15 dimensões, pesos, controles), `design-system.md` (tokens do dashboard), `skills-manifest.json` (skills orquestradas), `prompts/` (personas: `maestro.md`, `revisor.md`, `implementador-relatorio.md`, `especialista-*.md`) |
| `schemas/` | `audit.schema.json` (contrato do dataset), `findings.schema.json` (achado), `correction-board.schema.json` (estado do Kanban) |
| `templates/` | `report.html` + `report.css` + `report.js` — dashboard autocontido e versionado; `window.AUDIT` = diagnóstico imutável, `window.BOARD` = estado do Kanban injetado |
| `scripts/` | `generate-report.py` (dataset → HTML), `validate-report.py` (contrato + regras semânticas; exit 0/1) |
| `tests/` | `fixtures/demo-audit.json` (`is_demo: true`), `test_validation.py`, `report.spec.js` (Playwright) |
| `assets/` | `mockup.png` (visão executiva), `board-mockup.png` (Kanban aprovado), `workflow.png` (fluxo das etapas) |

## Regras obrigatórias

- Modo diagnóstico, somente leitura do código-fonte. Preserve configuração, dependências e dados. Grave apenas os entregáveis em `audit/`, evidências sanitizadas e arquivos intermediários temporários. Não implemente correções.
- Não crie commits, branches, issues ou propostas OpenSpec sem autorização explícita. Não publique nem envie relatórios externamente sem autorização.
- Análise defensiva e evidência verificável. Não crie exploits nem reproduza ataques. Não exponha segredos, dados pessoais ou informações sensíveis em prompts, logs e relatórios.
- Registre limitações, pré-requisitos ausentes e áreas não analisadas. Não invente resultados, métricas nem vulnerabilidades.
- Deduplique achados por causa raiz e controle afetado, preservando referências e autoria (skill e trilha de origem).
- O Board de Correções é metadado de trabalho: mover um card não autoriza alteração de código, não dispara implementação/commit/OpenSpec e não muda o status do achado. Concluído exige validação registrada; Maestro grava o estado canônico sob autorização.

## 1. Solicitação

- O usuário aciona a auditoria sobre o projeto (repositório): frontend, backend, banco e infraestrutura.
- Confirme a raiz do projeto e o snapshot auditado (commit ou manifesto sha256 quando não houver git). Registre-o na cobertura.
- Se o usuário restringir o escopo (ex.: "só segurança", "só backend"), execute apenas as trilhas aplicáveis e registre a restrição.

## 2. Coordenação (Maestro)

O Maestro planeja e distribui. Ele não executa as análises — use `references/prompts/maestro.md` como brief completo.

- Inventarie linguagens, frameworks, versões declaradas e verificadas, dependências, arquitetura, diretórios, banco, infra, CI/CD, autenticação e autorização, testes, práticas de desenvolvimento e documentação. Diferencie o definido no projeto do verificado em execução.
- Selecione as skills aplicáveis à stack identificada conforme `references/skills-manifest.json`. Marque as demais como não aplicáveis, com motivo.
- Defina o plano de execução: trilhas, responsáveis, ordem, dependências entre análises e formato de retorno.
- Distribua as análises aos especialistas (briefs em `references/prompts/especialista-*.md`), preferencialmente agentes com shell em paralelo. Dê a cada um recorte, formato de retorno e as mesmas regras de leitura, privacidade e escrita.
- **Especialistas precisam de shell e leitura dos SKILL.md.** Skills cujo procedimento executa scripts (`advise.cjs`, `collect.py`, linters, scanners) não podem ser delegadas a agentes read-only sem shell: o Maestro roda os scripts prescritos antes/durante a delegação, ou o especialista marca a skill como `parcial` declarando o que não executou. Arquivos de skill fora das raízes de leitura do subagente devem ser colados no brief, não apenas referenciados por caminho.
- Quando a própria skill exigir aprovação do usuário antes de escalar (ex.: security-audit pergunta antes de abrir dezenas de agentes; supply-chain consulta APIs externas), o Maestro pergunta antes de iniciar a trilha — não no meio dela.
- Se a delegação estiver indisponível, execute as trilhas em sequência e registre a limitação.

## 3. Execução das análises (especialistas em paralelo)

Seis trilhas agrupam as skills. Leia o `SKILL.md` de cada skill antes de usá-la e, havendo homônimas, prefira as origens indicadas.

| Trilha | Recorte | Skills |
|---|---|---|
| **SEC** — Segurança | Vulnerabilidades, ameaças, cadeia de suprimentos | `security-audit` (Cloudflare), `supply-chain-risk-auditor` (Trail of Bits) |
| **ARQ** — Arquitetura | Estrutura, acoplamento, dívida técnica | `improve-codebase-architecture` (Matt Pocock), `tech-debt-audit` (ksimback) |
| **ENG** — Engenharia | Qualidade de código e performance | `code-review-and-quality`, `performance-optimization` (Addy Osmani) |
| **INF** — Infraestrutura | CI/CD e observabilidade | `ci-cd-and-automation`, `observability-and-instrumentation` (Addy Osmani) |
| **UX** — Frontend / UX | Acessibilidade | `accessibility-engineering` (Addy Osmani) |
| **STK** — Stack Tecnológica | Dependências, inventário e baseline | `architect-playbook-audit` (Codewalnut), `supply-chain-risk-auditor` (Trail of Bits) |

- `supply-chain-risk-auditor` aparece em SEC e STK: execute-a uma vez e alimente as duas trilhas com os recortes relevantes.
- Use apenas passos compatíveis com modo diagnóstico. Nada de correções nem mutações.
- Por skill, registre: concluída, parcial, indisponível ou não aplicável — com motivo e evidência do que foi feito.
- Cada especialista devolve achados brutos no formato de `schemas/findings.schema.json`, com evidência e referências (arquivo:linha ou artefato observado).

## 4. Revisão e validação (revisores)

Uma passada separada da execução, preferencialmente por agentes distintos (`references/prompts/revisor.md`).

- Confirme evidências: cada achado tem evidência verificável ou é marcado como hipótese ou limitação.
- Remova duplicidades: consolide em um único ID e registre os `raw_ids` e skills que corroboraram.
- Valide riscos e severidades: calibre a classificação; críticos e altos recebem segunda revisão independente. Sem revisão independente, declare a pendência.
- Para evidência sem linha de código, cite o artefato, a observação ou a saída da ferramenta e justifique a ausência.

Formato por achado: `schemas/findings.schema.json` — ID estável, dimensão, severidade, status, confiança, localização, evidência, causa raiz, impactos, recomendação, esforço, critérios de aceite, revisão e skills de origem.

## 5. Consolidação (Maestro)

- Integre os resultados das trilhas em um diagnóstico único, já deduplicado, no dataset **`audit-data.json`** conforme `schemas/audit.schema.json` e `references/report-requirements.md`.
- Pontue as 15 dimensões conforme `references/scoring-methodology.md`: controles com pesos definidos antes de pontuar; 1 atendido, 0,5 parcial, 0 falhou; nota = 100 × soma ponderada ÷ soma dos pesos verificados. Dimensão sem evidência fica "não avaliada" (`score: null`), fora da nota agregada, com pesos e exclusões explícitos.
- Calcule o `health_score` como média ponderada das dimensões avaliadas e o `quality_gate` conforme a política registrada no dataset.
- **Valide:** `python3 scripts/validate-report.py --input audit-data.json` — exit 0 obrigatório antes de gerar o relatório.
- **Gere:** `python3 scripts/generate-report.py --input audit-data.json --output report.html [--board work/correction-board.json]` — injeta o JSON sanitizado no template versionado (`templates/`).
- Inicialize/atualize o **Board de Correções** em `audit/work/correction-board.json` (`schemas/correction-board.schema.json`): tarefas ligadas aos achados/remediações com IDs estáveis `COR-*`, todas começando em `backlog` (ou `prioridade_alta` se já triadas). Status de tarefa é independente de status de achado; nunca marcar correção implementada sem evidência.
- Preserve rodadas anteriores: mova o conteúdo de `audit/latest/` para `audit/history/<audit-id>/` antes de sobrescrever. O board em `audit/work/` persiste entre rodadas e reconcilia por IDs estáveis — não duplicar tarefas nem apagar histórico.

## 6. Entregas e próximos passos

Estrutura de saída no repositório auditado:

```
audit/
├── work/
│   └── correction-board.json  # Board de Correções — estado de trabalho versionado (revision, tasks, event_log)
├── latest/                    # rodada corrente
│   ├── audit-data.json        # dataset canônico (contrato schemas/audit.schema.json)
│   ├── report.html            # dashboard gerado pelo template versionado
│   ├── report.md              # relatório técnico com IDs e referências
│   ├── findings.json          # achados validados (mesmos IDs do dataset)
│   ├── stack-inventory.md     # tecnologias, versões, finalidade e fontes
│   ├── architecture.md        # componentes, fluxos e limites de confiança
│   ├── remediation-plan.md    # fases, prioridades, critérios de aceite e quick wins
│   └── coverage.md            # escopo, snapshot, skills, lacunas e métodos
└── history/<audit-id>/        # rodadas anteriores, mesmo layout
```

**Visualização local (porta loopback):** após validar e gerar `audit/latest/report.html`, disponibilize o relatório em uma porta local livre em `127.0.0.1` para garantir persistência estável do Board Kanban (`localStorage`) e exportação PDF confiável:
- Comando preferencial (escolhe automaticamente uma porta livre a partir da `8891`, somente `127.0.0.1`): `npx --yes github:Rafaelmms/audit-kit serve --project .` (em background quando o ambiente suportar processos persistentes).
- Fallback caso `npx` não esteja disponível: `python3 -m http.server <porta-livre> --bind 127.0.0.1 --directory audit/latest`.
- Nunca exponha o relatório em `0.0.0.0`. Informe na resposta final tanto a URL local (`http://127.0.0.1:<porta>/report.html`) quanto o caminho offline (`audit/latest/report.html`).

**Aprovação humana:** apresente os entregáveis, os achados prioritários e as limitações. O usuário revisa os resultados e seleciona as melhorias que serão implementadas.

**OpenSpec:** somente após autorização explícita, transforme as melhorias aprovadas em propostas (specs), tarefas ou issues. Não inicie nenhuma implementação automaticamente — a execução encerra com a entrega do diagnóstico.
