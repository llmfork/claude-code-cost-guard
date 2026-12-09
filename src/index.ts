const ANTHROPIC_ROOT_URL = normalizeAnthropicBaseUrl(
  process.env.ANTHROPIC_BASE_URL ?? 'https://api.llmfork.com',
);
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? 'sk-lfrk-v1-YOUR_KEY';
const CONTEXT_CLIFF_LIMIT = 200_000;

export interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CountTokensResponse {
  input_tokens: number;
}

export interface GlassBoxTelemetry {
  /** Observed cache-read share (0.00-1.00), cumulative in RAM on SSE and per-request on non-SSE. */
  cacheRatio: string | null;
  /** Commercial upstream pool class (reports pool class only; does not prove model identity or prevent billing). */
  upstreamClass: string | null;
  /** Microdollars saved by the 60s Loop Breaker. */
  loopSavedUusd: string | null;
}

export interface SubagentResult extends GlassBoxTelemetry {
  model: string;
  text: string;
}

export interface DryRunPingResult {
  model: string;
  mode: string | null;
  costUusd: string | null;
  settlementStatus: string | null;
}

function extractGlassBoxTelemetry(headers: Headers): GlassBoxTelemetry {
  return {
    cacheRatio: headers.get('x-llmfork-cache-ratio'),
    upstreamClass: headers.get('x-llmfork-upstream-class'),
    loopSavedUusd: headers.get('x-llmfork-loop-saved-uusd'),
  };
}

/**
 * Ensures ANTHROPIC_BASE_URL points to the root domain (https://api.llmfork.com)
 * without a trailing /v1 suffix, preventing /v1/v1/messages errors.
 */
export function normalizeAnthropicBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '').replace(/\/v1$/, '');
}

/**
 * Recommends 5m (1.25x write) vs 1h (2.00x write) TTL based on expected turn gap.
 */
export function chooseCacheTtl(expectedPauseSeconds: number): '5m' | '1h' {
  return expectedPauseSeconds > 270 ? '1h' : '5m';
}

/**
 * Verifies Anthropic-compatible connectivity and credentials at $0.00 balance via llmfork/ping.
 */
export async function verifyDryRunPing(): Promise<DryRunPingResult> {
  const model = 'llmfork/ping';
  const res = await fetch(`${ANTHROPIC_ROOT_URL}/v1/messages`, {
    method: 'POST',
    headers: {
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 32,
      messages: [{ role: 'user', content: 'ping' }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Ping check failed with HTTP ${res.status}: ${await res.text()}`);
  }

  return {
    model,
    mode: res.headers.get('x-llmfork-mode'),
    costUusd: res.headers.get('x-llmfork-cost-uusd'),
    settlementStatus: res.headers.get('x-llmfork-settlement-status'),
  };
}

export async function countAnthropicTokens(params: {
  model: string;
  system: string;
  messages: AnthropicMessage[];
}): Promise<number> {
  const res = await fetch(`${ANTHROPIC_ROOT_URL}/v1/messages/count_tokens`, {
    method: 'POST',
    headers: {
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(`count_tokens failed with HTTP ${res.status}: ${await res.text()}`);
  }

  const body = (await res.json()) as CountTokensResponse;
  return body.input_tokens;
}

/**
 * Runs a separate low-cost subagent call so the primary coding session never
 * switches canonical model or thinking/effort mid-thread (preserving KV-cache).
 *
 * WARNING: Defaults to 'anthropic/claude-haiku-5.5'. Keep subagent context strictly
 * <= 100K tokens because Haiku 5.5 applies a 5.00x long-context multiplier > 100K;
 * for larger tasks use 'anthropic/claude-sonnet-5.5' or 'anthropic/claude-opus-5.5'
 * (which remain linear up to 1M tokens).
 */
export async function runIsolatedSubagent(params: {
  taskPrompt: string;
  subagentModel?: string;
}): Promise<SubagentResult> {
  const model = params.subagentModel ?? 'anthropic/claude-haiku-5.5';
  const res = await fetch(`${ANTHROPIC_ROOT_URL}/v1/messages`, {
    method: 'POST',
    headers: {
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 512,
      messages: [{ role: 'user', content: params.taskPrompt }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Subagent request failed with HTTP ${res.status}: ${await res.text()}`);
  }

  const data = (await res.json()) as {
    model?: string;
    content?: Array<{ type?: string; text?: string }>;
  };
  return {
    model: data.model ?? model,
    text: data.content?.find((block) => block.type === 'text')?.text ?? '',
    ...extractGlassBoxTelemetry(res.headers),
  };
}

export async function guard200kBeforeTurn(params: {
  model: string;
  system: string;
  messages: AnthropicMessage[];
}): Promise<{ inputTokens: number; within200kLimit: boolean }> {
  const inputTokens = await countAnthropicTokens(params);
  return {
    inputTokens,
    within200kLimit: inputTokens < CONTEXT_CLIFF_LIMIT,
  };
}

async function main(): Promise<void> {
  if (!process.env.ANTHROPIC_API_KEY) {
    process.stdout.write(
      `Set ANTHROPIC_API_KEY=sk-lfrk-v1-YOUR_KEY and ANTHROPIC_BASE_URL=${ANTHROPIC_ROOT_URL} to run live checks.\n`,
    );
    return;
  }

  const ping = await verifyDryRunPing();
  process.stdout.write(
    `Ping OK: model=${ping.model} mode=${ping.mode ?? 'none'} costUusd=${ping.costUusd ?? 'none'} settlement=${ping.settlementStatus ?? 'none'}\n`,
  );

  const sampleCheck = await guard200kBeforeTurn({
    model: 'anthropic/claude-sonnet-5.5',
    system: 'Keep KV-cache prefixes stable across turns.',
    messages: [{ role: 'user', content: 'Check 200K guard threshold' }],
  });
  process.stdout.write(
    `Base=${ANTHROPIC_ROOT_URL} inputTokens=${sampleCheck.inputTokens} within200k=${sampleCheck.within200kLimit} ttl=${chooseCacheTtl(30)}\n`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void main();
}
