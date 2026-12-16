# Metodologia de pontuação, severidade e Quality Gate (v1.0)

## Controles e estados
- Catálogo de controles por dimensão: identificador, descrição, critério de aceite, peso positivo, método. Pesos congelados antes de avaliar. Default: pesos iguais; mudança é configurável, documentada e não retroativa.
- Estados de controle: `aprovado` (1), `parcial` (0.5), `reprovado` (0), `nao_avaliado`, `nao_aplicavel`. N/A e não avaliado fora do numerador e denominador. Parcial exige evidência do que passou e falhou.
- Nota = 100 × Σ(peso × valor) / Σ(pesos avaliados). Sem controle avaliado → null/N/A.
- Cobertura = Σ pesos avaliados / Σ pesos aplicáveis (inclui não avaliados). Denominador desconhecido → N/A.
- Exibir numerador, denominador, pesos, contagens, versão e confiança.

## Health Score
- Média ponderada das notas das dimensões avaliadas (peso configurável por dimensão). Uma casa decimal. Cobertura ponderada separada. Não confundir cobertura de auditoria com cobertura de testes.
- Faixas: [0,20) Crítica · [20,40) Insatisfatória · [40,60) Regular · [60,80) Boa · [80,95) Muito boa · [95,100] Excelente (valor não arredondado).
- Comparar rodadas apenas com metodologia e escopo compatíveis.

## Severidade e status
- Severidades: `critical`, `high`, `medium`, `low`, `info`. Impacto e probabilidade justificados; CVSS só com vetor e versão.
- Confiança: alta/media/baixa/desconhecida (qualitativa, sem percentual inventado).
- Status: `confirmado`, `potencial`, `inconclusivo`, `falso_positivo`, `resolvido` (somente revalidação). Separar severidade de status e de prioridade.
- Falsos positivos e resolvidos têm contadores separados e não aparecem como riscos ativos.

## Quality Gate
- Crítico **confirmado** aberto = reprovado, independentemente da nota.
- Controle obrigatório reprovado bloqueia; risco alto não aceito bloqueia conforme política registrada.
- Críticos potenciais não validados ou obrigatórios não avaliados = inconclusivo (quando não há bloqueio confirmado).
- Aprovado com ressalvas exige exceção registrada. Sem política definida, não declarar aprovação plena.
- Registrar critérios, evidências, exceções, autoridade, data, motivos. Cobertura mínima/testes/build configuráveis. Nota geral não é o único gate.

## Achados e histórico
- brutos = registros das fontes; únicos = grupos deduplicados; duplicates_removed = bruto − únicos só se todos os brutos mapeiam a um grupo. Descartes apresentados separadamente e reconciliados.
- Duplicidades preservam IDs de origem (`raw_ids`, `skill_ids`).
- Histórico: novos, persistentes, resolvidos revalidados, regressões, não reavaliados, mudanças de severidade. Nunca marcar resolvido por ausência de nova detecção.
