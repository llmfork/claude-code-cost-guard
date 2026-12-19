# Claude Code & Cline Cost Guard Cookbook (`LLMFork` TypeScript Starter)

> **LLMFork — B2B DevOps & Cost-Control Platform for AI Agents**

- Agent Hub: [Claude Code (EN)](https://llmfork.com/agents/claude-code) · [PT-BR](https://llmfork.com/pt-br/agents/claude-code) · [ES (LATAM)](https://llmfork.com/es/agents/claude-code) · [Cline (EN)](https://llmfork.com/agents/cline)
- Interactive Savings Calculator: [EN](https://llmfork.com/#calculator) · [PT-BR](https://llmfork.com/pt-br/#calculator) · [ES (LATAM)](https://llmfork.com/es/#calculator)

---

## EN — KV-Cache Hygiene, Context Cliff Guards & Subagent Isolation

This TypeScript-first cookbook shows how to run `Claude Code` and `Cline` (Anthropic mode) through `LLMFork` without breaking prompt caching or hitting unexpected long-context multipliers:

1. **Root Anthropic Base URL (Never Append `/v1`):**
   ```bash
   cp .env.example .env
   export ANTHROPIC_BASE_URL="https://api.llmfork.com"
   export ANTHROPIC_API_KEY="sk-lfrk-v1-YOUR_KEY"
   claude --model anthropic/claude-sonnet-5.5
   ```
2. **2026 Cache-Read Rates & KV-Cache Hygiene:** Never switch model or `thinking`/`effort` mid-session. Use `5m` (`1.25x` write) for interactive coding loops and reserve `1h` (`2.00x` write) for pauses > 5 minutes.
   - `0.025x` cached read: `anthropic/claude-fable-5.2` (linear up to `1M`)
   - `0.05x` cached read: `anthropic/claude-opus-5.5`, `anthropic/claude-sonnet-5.5` (linear up to `1M`), and `openai/gpt-6.2` / `openai/gpt-6.1` (`> 272K` cliff)
   - `0.0606x` cached read: `deepseek/deepseek-v4-pro` (`$0` cache write)
   - `0.10x` cached read: `anthropic/claude-haiku-5.5` (`<= 100K`; `5.00x` multiplier `> 100K`), `anthropic/claude-haiku-4.5`, and `anthropic/claude-sonnet-4.6` (`> 200K` cliff)
   - `0.25x` cached read: `x-ai/grok-4.7` (`> 200K` cliff)
   - Offload cheap classification/summarization to `runIsolatedSubagent()` (`anthropic/claude-haiku-5.5`, keep subagent context strictly `<= 100K`; for larger contexts use `anthropic/claude-sonnet-5.5` or `anthropic/claude-opus-5.5`) so the main thread keeps reading cached prefixes (saving **up to ~88%–97.5%** on repeated input tokens and **~50–80%** on total workflow spend).
3. **Context Cliff Guards (`100K / 200K / 272K`):** Claude Fable 5.2, Opus 5.5, and Sonnet 5.5 stay linear up to `1M`. Run `guard200kBeforeTurn()` against `/v1/messages/count_tokens` (works at `$0.00` balance) and enable per-key Cliff Guards to prevent `> 100K` (`5.00x` on Haiku 5.5), `> 200K` (Sonnet 4.6, Haiku 4.5, Grok 4.7), and `> 272K` (GPT-6.2/6.1) surcharges.
4. **Glass-Box Telemetry & `llmfork/ping`:**
   - **Common headers:** `X-LLMFork-Cache-Ratio` (observed cache-read share `0.00–1.00`, cumulative in RAM on SSE and per-request on non-SSE, letting you audit real cache hits against silent `1.00x` billing), `X-LLMFork-Upstream-Class` (commercial upstream pool class — reports pool tier only; it does not prove model identity or prevent billing), and `X-LLMFork-Loop-Saved-Uusd`.
   - **Model integrity:** Strict canonical matching (`ZERO silent downgrades`) + conditional `X-LLMFork-Resolved-Model` (when opting into `llmfork/budget-guard`).
   - **Zero-cost `llmfork/ping` (`$0.00`):** `verifyDryRunPing()` validates `POST /v1/messages` at `$0.00` balance and inspects `X-LLMFork-Mode: dry_run`, `X-LLMFork-Cost-Uusd: 0`, and `X-LLMFork-Settlement-Status: PING_FREE`.
5. **Branch-Scoped Task Budget Passes (`59` Models / `17` Labs):** Mint per-branch keys with `maxSpendUusd` caps so runaway loops halt cleanly on `HTTP 402` (`key_spend_cap_exceeded`) before upstream dispatch, then use **In-Place Extend** in the Console to continue without rotating keys or breaking your KV-cache prefix.

### Cline (Anthropic Mode) Config

```json
{
  "apiProvider": "anthropic",
  "anthropicBaseUrl": "https://api.llmfork.com",
  "anthropicApiKey": "sk-lfrk-v1-YOUR_KEY",
  "apiModelId": "anthropic/claude-sonnet-5.5"
}
```

```bash
npm install
npm run typecheck
npm start
```

Funding (EN): Prepaid `USDC`/`USDT` from `$5.00` across 7 networks (**Arbitrum One, Base, Polygon, BNB Smart Chain, TON, Tron TRC-20, Ethereum ERC-20**) — `$0.00` gateway fee on L2/BSC/TON. See [llmfork.com/pay](https://llmfork.com/pay).

---

## PT-BR — Higiene de KV-Cache, Travas de Contexto e Subagentes

Este cookbook TypeScript-first mostra como configurar `Claude Code` e `Cline` (modo Anthropic) na `LLMFork` preservando o cache nativo e evitando degraus de contexto:

1. **URL Base Anthropic na Raiz (Sem `/v1`):**
   ```bash
   cp .env.example .env
   export ANTHROPIC_BASE_URL="https://api.llmfork.com"
   export ANTHROPIC_API_KEY="sk-lfrk-v1-YOUR_KEY"
   claude --model anthropic/claude-sonnet-5.5
   ```
2. **Tarifas 2026 e Higiene de KV-Cache:** Nunca troque o modelo nem altere `thinking`/`effort` na mesma sessão. Prefira TTL de `5m` (`1.25x`) em loops ativos em vez de `1h` (`2.00x`). Leituras em cache: `0.025x` no Claude Fable 5.2 (linear `1M`), `0.05x` no Opus/Sonnet 5.5 (lineares `1M`) e GPT-6.2/6.1 (`> 272K`), `0.0606x` no DeepSeek V4 Pro, `0.10x` no Haiku 5.5 (`<= 100K`; `5.00x > 100K`) e Haiku 4.5 / Sonnet 4.6 (`> 200K`), e `0.25x` no Grok 4.7 (`> 200K`). Isole tarefas curtas em `runIsolatedSubagent()` (`anthropic/claude-haiku-5.5`, mantendo `<= 100K` tokens) para economizar **até ~88%–97.5%** no input repetido (**~50–80%** na fatura total).
3. **Trava de Degraus (`100K / 200K / 272K`):** Claude Fable 5.2, Opus 5.5 e Sonnet 5.5 permanecem lineares até `1M`. Valide o contexto em `/v1/messages/count_tokens` antes que multiplicadores entrem em vigor em modelos com degrau (`> 100K` no Haiku 5.5, `> 200K` no Sonnet 4.6 / Haiku 4.5 / Grok 4.7 e `> 272K` no GPT-6.2/6.1).
4. **Telemetria Glass-Box e `llmfork/ping` (`$0.00`):**
   - **Headers comuns:** `X-LLMFork-Cache-Ratio` (fração observada de cache-read `0.00–1.00`, acumulada em RAM no SSE e por chamada no non-SSE, para auditar contra cobrança silenciosa de `1.00x`), `X-LLMFork-Upstream-Class` (classe comercial do pool — informa apenas o pool e não comprova identidade do modelo nem impede cobrança) e `X-LLMFork-Loop-Saved-Uusd`.
   - **Integridade:** match canônico estrito (`ZERO silent downgrades`) + `X-LLMFork-Resolved-Model` condicional (ex.: em `llmfork/budget-guard`).
   - **Dry-run gratuito:** `verifyDryRunPing()` retorna `X-LLMFork-Mode: dry_run`, `X-LLMFork-Cost-Uusd: 0` e `X-LLMFork-Settlement-Status: PING_FREE`.
5. **Pagamento sem IOF:** Evite os `+11.92%` (`~5.5%` cartão + `3.5%` IOF + `~2.5%` spread) usando `USDC`/`USDT` em 7 redes (**Arbitrum One, Base, Polygon, BNB Smart Chain, TON, Tron TRC-20 e Ethereum ERC-20**, a partir de `$5.00`, taxa de gateway `$0.00` em L2/BSC/TON) com recibos PDF com CNPJ. Veja [llmfork.com/pt-br/pay](https://llmfork.com/pt-br/pay), [llmfork.com/pt-br/agents/claude-code](https://llmfork.com/pt-br/agents/claude-code) e [llmfork.com/pt-br/#calculator](https://llmfork.com/pt-br/#calculator).

---

## ES — Higiene de KV-Cache, Límites de Contexto y Subagentes (LATAM)

Esta guía TypeScript-first muestra cómo operar `Claude Code` y `Cline` (modo Anthropic) sobre `LLMFork` desde LATAM sin rechazos de tarjeta ni pérdida de caché:

1. **URL base Anthropic raíz (nunca agregues `/v1`):**
   ```bash
   cp .env.example .env
   export ANTHROPIC_BASE_URL="https://api.llmfork.com"
   export ANTHROPIC_API_KEY="sk-lfrk-v1-YOUR_KEY"
   claude --model anthropic/claude-sonnet-5.5
   ```
2. **Tarifas 2026 e higiene de KV-Cache:** No cambies de modelo ni ajustes `thinking`/`effort` en medio de una sesión. Usa TTL `5m` (`1.25x`) en bucles interactivos y `1h` (`2.00x`) solo en pausas > 5 minutos. Lecturas cacheadas: `0.025x` en Claude Fable 5.2 (lineal `1M`), `0.05x` en Opus/Sonnet 5.5 (lineales `1M`) y GPT-6.2/6.1 (`> 272K`), `0.0606x` en DeepSeek V4 Pro, `0.10x` en Haiku 5.5 (`<= 100K`; `5.00x > 100K`) y Haiku 4.5 / Sonnet 4.6 (`> 200K`), y `0.25x` en Grok 4.7 (`> 200K`). Delega tareas cortas a `runIsolatedSubagent()` (`anthropic/claude-haiku-5.5` siempre `<= 100K` tokens) para ahorrar **hasta ~88%–97.5%** en input repetido (**~50–80%** en el gasto total).
3. **Protección de escalones (`100K / 200K / 272K`):** Claude Fable 5.2, Opus 5.5 y Sonnet 5.5 son lineales hasta `1M`. Usa `guard200kBeforeTurn()` (`/v1/messages/count_tokens`) para frenar multiplicadores en modelos con escalón (`> 100K` Haiku 5.5, `> 200K` Sonnet 4.6 / Haiku 4.5 / Grok 4.7 y `> 272K` GPT-6.2/6.1).
4. **Telemetría Glass-Box y `llmfork/ping` (`$0.00`):**
   - **Cabeceras comunes:** `X-LLMFork-Cache-Ratio` (proporción observada `0.00–1.00`, acumulada en RAM en SSE y por solicitud en non-SSE, para auditar frente a cobros ocultos de `1.00x`), `X-LLMFork-Upstream-Class` (clase comercial del pool — no demuestra identidad del modelo ni impide cobros) y `X-LLMFork-Loop-Saved-Uusd`.
   - **Integridad:** coincidencia canónica estricta (`ZERO silent downgrades`) + `X-LLMFork-Resolved-Model` condicional (en `llmfork/budget-guard`).
   - **Prueba gratuita:** `verifyDryRunPing()` devuelve `X-LLMFork-Mode: dry_run`, `X-LLMFork-Cost-Uusd: 0` y `X-LLMFork-Settlement-Status: PING_FREE`.
5. **Fondeo LATAM:** Recarga desde `$5.00` en `USDC`/`USDT` por 7 redes (**Arbitrum One, Base, Polygon, BNB Smart Chain, TON, Tron TRC-20 y Ethereum ERC-20**, `$0.00` comisión en L2/BSC/TON) sin bloqueos bancarios. Consulta [llmfork.com/es/pay](https://llmfork.com/es/pay), [llmfork.com/es/agents/claude-code](https://llmfork.com/es/agents/claude-code) y [llmfork.com/es/#calculator](https://llmfork.com/es/#calculator).
