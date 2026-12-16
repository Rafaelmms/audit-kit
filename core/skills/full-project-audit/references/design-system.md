# Design System — Engineering Health Report (v1.1)

Referência visual: `assets/mockup.png` (visão executiva, sem Kanban integrado), `assets/board-mockup.png` (Board de Correções aprovado) e `assets/workflow.png` (fluxo). Reproduzir organização/hierarquia/proporções com máxima fidelidade; dados dos mockups são demonstrativos — não copiar valores.
Em caso de divergência entre imagem e texto, prevalecem as regras textuais v1.1.

## Princípios
- Layout fixo entre aplicações, agentes, providers e rodadas. Tema grafite/preto neutro inicial + light neutro opcional.
- **Anti-AI-slop**: superfícies sólidas neutras, sem gradientes, neon, glow, glassmorphism, sombras coloridas, superfícies azuis/roxas ou ícones decorativos. Cor somente em tags de severidade, marcadores de status e feedback de foco.
- Tipografia: Inter/system-ui para texto; JetBrains Mono/monospace para código. **Sem fontes externas** (offline).
- Grid 12 col; espaçamentos 8/16/24px; cards compactos; ícones SVG de traço consistente.
- Sidebar recolhível ~220–240px; header ~64px; desktop 1440–1920, tablet/mobile reflui.
- A11y: foco visível, contraste AA, teclado, labels, informação além de cor.
- N/A aparece como texto, nunca barra zero.

## Tokens (v1.1 — neutros)
- Dark: bg #101112 · surface #151617 · surface2/cards #1C1E20 · elevada #202225 · border #323437 · text #EDEDEE · muted #A6A8AC · primary #2563EB · accent #3B82F6
- Light: bg #F5F5F6 · surface #FFF · surface2 #F0F0F1 · border #D9DADE · text #1B1C1E · muted #5C5E63 · primary #1D4ED8
- Severidade: critical #DC2626 · high #EA580C · medium #CA8A04 · low #2563EB · info #64748B · resolvida/concluído #16A34A
- Marcadores de coluna do board: backlog #64748B · prioridade_alta #DC2626 · em_andamento #2563EB · validacao #7C3AED · concluido #16A34A
- Bordas 1px, raios 6–8px, espaçamento 8/12/16px.

## Composição (home)
- Sidebar: ícones + nav (22 seções).
- Header: projeto, rodada, snapshot, data, modo diagnóstico, exportar, tema.
- KPIs: gauge Health Score, Quality Gate, achados únicos ativos, severidades. Faixa secundária: bruto, deduplicados, confirmados, cobertura, skills, esforço.
- Linha 2: radar de saúde, barras das 15 dimensões, donut de severidade.
- Linha 3: principais achados, drawer de evidências, execução de skills, roadmap.
- **Nunca** renderizar colunas Kanban na home; o board é view exclusiva.
- Menu (23): Visão executiva, Saúde técnica, Segurança, Arquitetura, Stack tecnológica, Engenharia, Performance, Banco de dados, Dependências, Infraestrutura, DevSecOps, Testes, UX/acessibilidade, Observabilidade, Escalabilidade, Manutenibilidade, Documentação, Achados e evidências, Remediação, **Board de Correções**, Skills e agentes, Histórico, Quality Gate, Conclusão.

## Board de Correções (view exclusiva)
- Conteúdo exclusivamente Kanban: título discreto, busca/filtros/reset, exportar/importar estado, contadores por coluna. Sem radar, donuts, KPIs, evidências permanentes ou tabelas fora das colunas. Contagens globais de severidade só como tags compactas na barra do board.
- Cinco colunas exatas, nesta ordem: Backlog · Prioridade Alta · Em andamento · Validação · Concluído. Cabeçalhos neutros com marcador pequeno colorido + contador.
- Card compacto: ID estável, título, tag de severidade, dimensão, esforço (ou N/A), responsável confirmado ou "sugerido:" explícito, sinal de bloqueio/dependências só quando existirem.
- Detalhe sob demanda em drawer/modal sobreposto — nunca painel permanente.
- Desktop: 5 colunas lado a lado com rolagem vertical de cards; telas pequenas: rolagem horizontal das colunas sem truncar cards.

## Gráficos
- gauge, radar (não plotar N/A como 0), barras horizontais, donut, severidade empilhada por dimensão, heatmap prob×impacto, achados por módulo, evolução histórica, impacto×esforço, timeline, matriz skill×dimensão, inventário.
- Legenda, unidade, universo e fonte sempre visíveis; tabela alternativa para cada gráfico.
