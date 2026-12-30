// What one request used, as the service itself reports it. Nothing here
// estimates anything: a number that didn't come stays out.
const count = (value) =>
  Number.isFinite(value) && value >= 0 ? value : undefined;
function usageOf(event) {
  const used =
    event?.usage ?? event?.message?.usage ?? event?.response?.usage ?? null;
  if (!used || typeof used !== "object") return null;
  const read = count(used.cache_read_input_tokens);
  const made = count(used.cache_creation_input_tokens);
  // Anthropic counts what comes from its cache apart from the rest.
  const sent = count(used.prompt_tokens) ?? count(used.input_tokens);
  return {
    in: sent === undefined ? undefined : sent + (read ?? 0) + (made ?? 0),
    out: count(used.completion_tokens) ?? count(used.output_tokens),
    cached:
      read ??
      count(used.prompt_tokens_details?.cached_tokens) ??
      count(used.input_tokens_details?.cached_tokens),
    // OpenRouter says what it charged, in credits. One credit is a US dollar.
    cost: count(used.cost),
  };
}
// Adds the requests of one task up. Call it for each one that is sent, and the
// answer with every report about it. A later report replaces an earlier one.
function meter(ai, changed = () => {}) {
  ai.requests++;
  let before;
  return (event) => {
    const now = usageOf(event);
    if (!now) return;
    if (!before) ai.reported = (ai.reported ?? 0) + 1;
    before ??= {};
    for (const [key, value] of Object.entries(now)) {
      if (value === undefined) continue;
      const next = key === "in" ? Math.max(value, before.in ?? 0) : value;
      ai[key] = (ai[key] ?? 0) + next - (before[key] ?? 0);
      before[key] = next;
    }
    changed();
  };
}
module.exports = { usageOf, meter };
