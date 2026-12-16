# Mapeamento de modelos das personas

Fonte canônica de harness, provider, modelo e reasoning das personas.
Ajuste os identificadores conforme os harnesses e modelos habilitados no seu ambiente.

| ID | Persona | Prompt (global / projeto) | Harness | Modelo | Reasoning padrão |
|---|---|---|---|---|---|
| P01 | Maestro | `personas/maestro.md` | `claude` | `opus` | `xhigh` |
| P02 | UX/UI Designer | `personas/ux-ui-designer.md` | `antigravity` | `gemini-4-neon` | `high` |
| P03 | Developer Frontend | `personas/developer-frontend.md` | `codex` | `gpt-6-sol` | `high` |
| P04 | Developer Backend | `personas/developer-backend.md` | `devin` | `swe-2-1-medium` | `max` |
| P05 | Code Reviewer | `personas/code-reviewer.md` | `cursor` | `claude-opus-5-5` | `high` |
| P06 | QA & Security Reviewer | `personas/qa-security-reviewer.md` | `antigravity` | `gemini-4-neon` | `high` |
| P07 | Agente Mockup | `personas/agente-mockup.md` | `devin` | `swe-2-1-medium` | `max` |

## Observações

- **Escopo dos prompts:** em instalação global ficam em `~/.agents/personas/`; em instalação por projeto ficam em `<repo>/.agents/personas/`.
- **P01 (Maestro)** é a sessão principal: o modelo é escolhido ao abrir a sessão, não recriado como agente filho.
- Na primeira mensagem, todo especialista recebe a instrução de ler e seguir o arquivo da coluna **Prompt** antes de executar a tarefa (harnesses que não são `claude` não carregam esses arquivos sozinhos).
- P07 (Agente Mockup) exige uma skill de renderização/preview de mockup quando usada para protótipos visuais.

## Alternativas sugeridas

| Persona | Modelo padrão | Alternativa | Quando usar |
|---|---|---|---|
| P05 Code Reviewer | `cursor` · `claude-opus-5-5` · `high` | `cursor` · `gpt-6.2-sol` · `high` | Quando o modelo principal atingir limite de uso; mantém diversidade de família em relação aos implementadores. |
| P05 Code Reviewer | `cursor` · `claude-opus-5-5` · `high` | `codex` · `gpt-6.2-sol` · `high` | Fallback quando o harness principal estiver indisponível. |
| P06 QA & Security Reviewer | `antigravity` · `gemini-4-neon` · `high` | `codex` · `gpt-6.2-astra` · `high` | Fallback quando o harness principal falhar durante validação. |
