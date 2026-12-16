# Identidade Visual — `audit-kit` (Família Spec Monitor Kit)

Alinhada 1:1 aos tokens do Monitor do `spec-driven-kit` (tema padrão **Limão** + estética pixel-crisp terminal).

## Paleta

| Token | Hex | ANSI TrueColor | Fallback 256 | Fallback 16 | Uso |
|---|---|---|---|---|---|
| `lime` (marca) | `#D4F53C` | `38;2;212;245;60` | `38;5;190` | `92` | Banner, trilho `│`, passo ativo, CTA final |
| `void` / `bg` | `#0B0C09` / `#000000` | — | — | — | Canvas dos SVGs e fundo escuro |
| `surface` | `#0F100C` / `#151611` | — | — | — | Cartões, barras e pílulas |
| `ink` | `#F4F5EF` | `38;2;244;245;239` | `97` | `97` | Títulos e texto principal |
| `muted` | `#9C9F91` | `38;2;156;159;145` | `38;5;247` | `90` | Descrições e metadados |
| `ok` | `#4ADE80` | `38;2;74;222;128` | `38;5;78` | `92` | Check `✓`, self-test `PASS`, badges |
| `blue` | `#60A5FA` | `38;2;96;165;250` | `38;5;75` | `94` | Board Kanban, personas, harnesses |
| `yellow` | `#FACC15` | `38;2;250;204;21` | `38;5;220` | `93` | Prompts interativos, alertas médios |
| `orange` | `#FB923C` | `38;2;251;146;60` | `38;5;209` | `33` | Modo diagnóstico, severidade alta |
| `red` | `#F87171` | `38;2;248;113;113` | `38;5;203` | `91` | Severidade crítica, erro de CLI |
| `purple` | `#C084FC` | `38;2;192;132;252` | `38;5;177` | `95` | Módulo opcional OpenSpec (`opsx-*`) |

## Regenerar imagens do repositório

```bash
npm run assets:gen
```

Todos os 10 SVGs em `assets/` são gerados deterministicamente a partir de `scripts/gen-assets.mjs`.
