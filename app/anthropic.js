const { WhisperGateway } = require("./vercel");
const { validModel } = require("./providers");
const { desktopTool } = require("./zoom");
const { events, checkFailure, cutOffReply } = require("./chat-stream");

const base = "https://api.anthropic.com/v1";
const version = "2026-10-21";
const headers = (key) => ({ "x-api-key": key, "anthropic-version": version });

async function anthropicModels(key, request = fetch) {
  if (!key) return [];
  const response = await request(base + "/models?limit=1000", {
    headers: headers(key),
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Anthropic model list unavailable.");
  const { data } = await response.json();
  // The newest ones come first.
  return data
    .filter(
      (m) =>
        validModel("anthropic", m?.id) &&
        m.capabilities?.image_input?.supported === true,
    )
    .map(({ id }) => ({ id }));
}

// Every other service takes OpenAI's messages, so translate those both ways.
// Claude ties its thoughts to an unchanged history. Jarvis takes pictures of
// earlier steps out of it, so no thoughts go back.
function input(messages) {
  const turns = [];
  const add = (role, ...content) => {
    if (turns.at(-1)?.role === role) turns.at(-1).content.push(...content);
    else turns.push({ role, content });
  };
  for (const { role, content, blocks, tool_call_id: id } of messages) {
    if (role === "system") continue;
    if (role === "tool")
      add("user", { type: "tool_result", tool_use_id: id, content });
    else if (blocks) add(role, ...blocks);
    else if (typeof content === "string")
      add(role, { type: "text", text: content });
    else
      add(
        role,
        ...content.map((part) => {
          if (part.type !== "image_url")
            return { type: "text", text: part.text };
          const [, media_type, data] = part.image_url.url.match(
            /^data:(image\/[a-z]+);base64,(.*)$/s,
          );
          return {
            type: "image",
            source: { type: "base64", media_type, data },
          };
        }),
      );
  }
  return turns;
}

const invalid = () => Error("The model sent an invalid response.");
// Its errors have names where others have numbers.
const codes = {
  overloaded_error: 529,
  rate_limit_error: 429,
  billing_error: 402,
  api_error: 500,
  timeout_error: 504,
};
async function readReply(response, signal, onText, label = "the model", used) {
  let blocks = [];
  let open, reason;
  for await (const event of events(response.body, signal, used)) {
    if (event.type === "error") {
      checkFailure(label, { code: codes[event.error?.type] });
      throw Error("The model stream failed.");
    }
    if (event.type === "content_block_start") {
      open = { ...event.content_block, json: "" };
      // Another model took over. A call from before that never counts.
      if (open.type === "fallback")
        blocks = blocks.filter(({ type }) => type === "text");
    }
    if (event.type === "content_block_delta") {
      const { type, text, partial_json: json } = event.delta ?? {};
      if (!open) throw invalid();
      if (type === "text_delta") {
        open.text += text;
        onText?.([...blocks, open].map((block) => block.text ?? "").join(""));
      } else if (type === "input_json_delta") open.json += json;
    }
    if (event.type === "content_block_stop") {
      if (!open) throw invalid();
      const { type, text, id, name, json } = open;
      if (type === "text" && text) blocks.push({ type, text });
      if (type === "tool_use") blocks.push({ type, id, name, json });
      open = null;
    }
    if (event.type === "message_delta")
      reason = event.delta?.stop_reason ?? reason;
    if (event.type !== "message_stop") continue;
    if (reason === "max_tokens" || reason === "model_context_window_exceeded")
      throw cutOffReply();
    if (reason === "refusal")
      throw Error("Claude declined this request. Try other words.");
    const calls = blocks.filter(({ type }) => type === "tool_use");
    // Only a finished reply may run anything.
    const done = calls.length
      ? reason === "tool_use"
      : ["end_turn", "stop_sequence"].includes(reason);
    if (!done || open) throw invalid();
    return {
      role: "assistant",
      content:
        blocks
          .filter(({ type }) => type === "text")
          .map(({ text }) => text)
          .join("") || null,
      blocks: blocks.map(({ json, ...block }) =>
        block.type === "tool_use" ? { ...block, input: parsed(json) } : block,
      ),
      ...(calls.length && {
        tool_calls: calls.map(({ id, name, json }) => ({
          id,
          type: "function",
          function: { name, arguments: json || "{}" },
        })),
      }),
    };
  }
  throw invalid();
}
// The caller checks the text itself before it runs, so this copy is only for
// the history.
function parsed(json) {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

class Anthropic extends WhisperGateway {
  static label = "Anthropic";
  static endpoint = base + "/messages";
  // Another Claude can answer when a check stops one of these by mistake.
  get fallback() {
    return /^claude-(?:opus-5|sonnet-5-[5-9]|fable-5)/.test(this.model);
  }
  payload(messages, dialogue) {
    const { name, description, parameters } = desktopTool(this);
    const system = messages.find(({ role }) => role === "system")?.content;
    return {
      model: this.model,
      max_tokens: 64000,
      stream: true,
      // One click at a time needs no long thinking.
      output_config: { effort: "low" },
      ...(this.fallback && { fallbacks: "default" }),
      system: [
        { type: "text", text: system, cache_control: { type: "ephemeral" } },
      ],
      messages: input(messages),
      ...(!dialogue && {
        tools: [{ name, description, input_schema: parameters }],
        tool_choice: { type: "auto", disable_parallel_tool_use: true },
      }),
    };
  }
  send(url, init) {
    const { Authorization: _, ...rest } = init.headers;
    return super.send(url, {
      ...init,
      headers: {
        ...rest,
        ...headers(this.key),
        ...(this.fallback && {
          "anthropic-beta": "server-side-fallback-2026-07-01",
        }),
      },
    });
  }
  read(...args) {
    return readReply(...args);
  }
}
module.exports = { Anthropic, anthropicModels, input, readReply };
