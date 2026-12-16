# Convenção de Auditoria + OpenSpec (audit-kit)

## Modo diagnóstico (auditoria)
- Ao executar `/full-project-audit`, opere em **modo diagnóstico somente leitura** sobre o código-fonte.
- Grave entregáveis apenas em `audit/latest/` (`audit-data.json`, `findings.json`, `report.html`, `report.md`, `coverage.md`, `remediation-plan.md`, `stack-inventory.md`, `architecture.md`).
- **Não** implemente correções, **não** crie commits/branches e **não** abra propostas OpenSpec sem autorização explícita do usuário.

## Ponte Auditoria → OpenSpec
- Quando o usuário autorizar a correção de um ou mais achados do `audit/latest/report.html` (ou do Board de Correções):
  1. Referencie o ID estável do achado (ex.: `SEC-001`, `ARQ-004`) na proposta criada via `/opsx:propose` (`openspec-propose`).
  2. Registre entregas concluídas e pendências abertas no plano da change antes de arquivar (`/opsx:archive`).
  3. Somente mova o card para **Concluído** no Board de Correções após evidência verificável de execução e validação.

## Personas
- As personas instaladas ficam em `~/.agents/personas/` (global) ou `.agents/personas/` (projeto), com mapeamento de modelos em `modelos-personas.md`.
- Só assuma uma persona quando solicitado explicitamente pelo usuário (ex.: "atue como Maestro").
