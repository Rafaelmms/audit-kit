# Requisitos do relatório (templates + gerador)

## Fonte de dados única
- `audit-data.json` é a única fonte; arquivos auxiliares derivam dele. Schemas em `schemas/`.
- Campos derivados são calculados pelo gerador/validador, nunca inventados. `null` para desconhecido; array vazio só quando o conjunto é conhecido como vazio.

## Gerador (`scripts/generate-report.py`)
- Python 3, stdlib only, multiplataforma. Entrada `--input audit-data.json`, `--output report.html`.
- Injeta JSON sanitizado em template versionado: escapar `<` e delimitadores (`<`→`\u003c`, `>`→`\u003e`, `&`→`\u0026`) dentro do bloco de script.
- Saída determinística para mesmo template+dados (salvo metadata explícita). Nunca sobrescreve rodada anterior.

## Template (`templates/report.html|css|js`)
- HTML único autocontido: CSS/JS/SVG embutidos, sem CDN/rede/servidor.
- Renderização segura: `textContent` para dados não confiáveis; proibido `innerHTML` com dados do dataset; URLs permitidas (http/https apenas).
- Exportar seleção CSV/JSON; CSV com proteção contra formula injection (prefixar `'`.
- Impressão, tema dark/light persistido localmente, estados vazios e de erro visíveis.
- Não executar código/HTML proveniente das evidências.

## Validador (`scripts/validate-report.py`)
- Erros fatais: IDs duplicados; contagens divergentes (severity ≠ universo); referências quebradas; score fora de 0–100; dimensão ausente das 15; achado `confirmado` sem evidência; crítico aberto com gate `aprovado`; quality_gate sem política.
- Warnings: evidência sem método; status potencial sem limitação; controles sem critério; N/A com score; universos não reconciliados.
- Campos desconhecidos nunca viram zero. Reconciliar contagens por universo (bruto/único/ativo/FP/resolvido).

## Estrutura de saída por rodada
- `<workspace>/audit/latest/` = cópia da última rodada validada.
- `audit/history/<audit-id>/`: report.html, report.md, audit-data.json, findings.json, metrics.json, stack-inventory.json, skills-execution.json, coverage.json, quality-gate.json, architecture.md, remediation-plan.md, remediation-plan.json, validation.json, diagnostics/, evidence/.
