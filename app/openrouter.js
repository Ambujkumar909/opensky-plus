const ChatCompletions = require("./chat-completions");
const { WhisperGateway } = require("./vercel");
const { routerModels } = require("./providers");
const { serviceError, refusal } = require("./chat-stream");

async function catalog(request = fetch) {
  const response = await request("https://openrouter.ai/api/v1/models", {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("OpenRouter model list unavailable.");
  return routerModels((await response.json()).data);
}

// Short answers matter more than long thinking for one click at a time.
// `known` has what the list of models says about the chosen one.
function quick(model, known) {
  const effort =
    known?.[model] ??
    (["google/gemini-3.5-flash", "google/gemini-4-neon"].includes(model) ||
    model.startsWith("openai/gpt-6")
      ? "low"
      : null);
  return effort ? { reasoning: { effort } } : {};
}

// One status for three limits. The free one of the day is over until tomorrow,
// the one of the minute soon passes, and a busy model isn’t the person's limit.
// Even a refused request counts for the day, so ask again only once, and only
// when it says that the wait is short.
const limits = {
  day: "You’ve used today’s free OpenRouter requests. They come back tomorrow, or choose a paid model.",
  minute:
    "That was too many free OpenRouter requests in one minute. Wait a minute, then try again.",
  busy: "This model is busy on OpenRouter right now. It isn’t your limit. Try again soon, or choose another model.",
};
const longestWait = 20;
async function overLimit(res, signal, label) {
  const { reason = "", metadata } = await refusal(res, signal);
  const header = (name) =>
    Number(res.headers.get(name) ?? metadata?.headers?.[name] ?? NaN);
  const which = /free-models-per-day/i.test(reason)
    ? "day"
    : /per-min/i.test(reason)
      ? "minute"
      : metadata?.provider_name || metadata?.provider_code
        ? "busy"
        : null;
  const error = which ? Error(limits[which]) : serviceError(label, 429);
  if (which === "day") return error;
  const reset = (header("X-RateLimit-Reset") - Date.now()) / 1000;
  const wait = header("Retry-After") || (which === "minute" ? reset : NaN);
  if (wait > 0 && wait <= longestWait) error.wait = wait;
  return error;
}

// A used-up budget gets the same status as a request that it blocked.
async function refused(res, signal, label) {
  if (res.status === 429) return overLimit(res, signal, label);
  if (res.status !== 403) return serviceError(label, res.status);
  const { reason, limited } = await refusal(res, signal);
  const usedUp = limited || /^(?:Key|Budget) limit exceeded\b/.test(reason);
  return serviceError(label, usedUp ? 402 : 403);
}

class OpenRouter extends ChatCompletions {
  refused = refused;
  static stream = true;
  static label = "OpenRouter";
  static endpoint = "https://openrouter.ai/api/v1/chat/completions";
  static headers = { "X-Title": "Jarvis" };
  static rate = 24000;
  options() {
    return quick(this.model, this.thinking);
  }
  async voiceReady() {
    if (!this.audioEnabled)
      throw Error("Choose an OpenRouter model with audio input in Settings.");
  }
}
// The same service, with speech turned into text on this computer. It works
// with every model that can see the screen, not only those that hear audio.
class OpenRouterText extends WhisperGateway {
  refused = refused;
  static stream = true;
  static label = OpenRouter.label;
  static endpoint = OpenRouter.endpoint;
  static headers = OpenRouter.headers;
  options() {
    return quick(this.model, this.thinking);
  }
}
module.exports = { OpenRouter, OpenRouterText, catalog };
