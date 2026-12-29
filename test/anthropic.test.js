const test = require("node:test");
const assert = require("node:assert/strict");
const { Anthropic, anthropicModels } = require("../app/anthropic");
const { checkKey } = require("../app/connections");
const { recognize } = require("../app/ai");
const { defaults, saveConfig } = require("../app/providers");

// What the service sends, cut into pieces of any size.
function stream(...list) {
  const bytes = Buffer.from(
    list
      .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
      .join(""),
  );
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 7)
          controller.enqueue(new Uint8Array(bytes.subarray(i, i + 7)));
        controller.close();
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
}
const block = (index, content_block, ...deltas) => [
  { type: "content_block_start", index, content_block },
  ...deltas.map((delta) => ({ type: "content_block_delta", index, delta })),
  { type: "content_block_stop", index },
];
const says = (text, index = 0) =>
  block(
    index,
    { type: "text", text: "" },
    ...[...text].map((c) => ({ type: "text_delta", text: c })),
  );
const thinks = () =>
  block(
    0,
    { type: "thinking", thinking: "", signature: "" },
    { type: "signature_delta", signature: "abc" },
  );
const calls = (id, steps, index = 1, name = "desktop") =>
  block(
    index,
    { type: "tool_use", id, name, input: {} },
    ...JSON.stringify({ steps })
      .match(/.{1,5}/g)
      .map((partial_json) => ({ type: "input_json_delta", partial_json })),
  );
const ends = (stop_reason) => [
  { type: "message_delta", delta: { stop_reason }, usage: {} },
  { type: "message_stop" },
];
const start = { type: "message_start", message: { id: "msg_1" } };
const click = [{ action: "click", x: 500, y: 250, effect: "none" }];

function client(replies, overrides = {}) {
  const seen = { bodies: [], headers: [], done: [], errors: [], acted: [] };
  const next = [...replies];
  seen.client = new Anthropic(
    "sk-ant-test",
    {
      model: defaults.anthropic,
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => "data:image/jpeg;base64,AA==",
      act: async (steps) => {
        seen.acted.push(steps);
        return "Clicked";
      },
      error: (text) => seen.errors.push(text),
      done: (text) => seen.done.push(text),
      ...overrides,
    },
    async (url, init) => {
      assert.equal(url, "https://api.anthropic.com/v1/messages");
      assert.equal(init.redirect, "error");
      seen.headers.push(init.headers);
      seen.bodies.push(JSON.parse(init.body));
      return next.shift();
    },
  );
  return seen;
}

test("Claude clicks, sees the result and answers", async () => {
  const run = client([
    stream(
      start,
      ...thinks(),
      ...says("I’ll click it.", 1),
      ...calls("toolu_1", click, 2),
      ...ends("tool_use"),
    ),
    stream(start, ...says("Done. It’s open."), ...ends("end_turn")),
  ]);
  await run.client.ask("Click the button");
  assert.deepEqual(run.errors, []);
  assert.deepEqual(run.done, ["Done. It’s open."]);
  assert.equal(run.acted.length, 1);
  const [first, second] = run.bodies;
  assert.equal(run.headers[0]["x-api-key"], "sk-ant-test");
  assert.equal(run.headers[0].Authorization, undefined);
  assert.equal(first.model, "claude-opus-5-6");
  assert.equal(first.tools[0].name, "desktop");
  assert.equal(first.tools[0].input_schema.type, "object");
  // Settings that this model refuses.
  for (const name of ["thinking", "temperature", "top_p"])
    assert.equal(first[name], undefined);
  assert.equal(first.tool_choice.type, "auto");
  assert.deepEqual(first.messages[0].content.at(-1), {
    type: "image",
    source: { type: "base64", media_type: "image/jpeg", data: "AA==" },
  });
  // The roles take turns, the result comes first, and no thoughts go back.
  assert.deepEqual(
    second.messages.map(({ role }) => role),
    ["user", "assistant", "user"],
  );
  assert.deepEqual(second.messages[1].content, [
    { type: "text", text: "I’ll click it." },
    {
      type: "tool_use",
      id: "toolu_1",
      name: "desktop",
      input: { steps: click },
    },
  ]);
  assert.deepEqual(second.messages[2].content[0], {
    type: "tool_result",
    tool_use_id: "toolu_1",
    content: "Clicked",
  });
  assert.equal(second.messages[2].content.at(-1).type, "image");
});

test("nothing runs from a reply that isn’t finished or is refused", async () => {
  const call = [start, ...calls("toolu_1", click)];
  for (const [reply, expected] of [
    [call, /invalid response/],
    [[...call, ...ends("end_turn")], /invalid response/],
    [[...call, ...ends("refusal")], /declined/],
    [
      [...call, { type: "error", error: { type: "overloaded_error" } }],
      /Anthropic returned 529/,
    ],
    [
      [...call, { type: "error", error: { type: "rate_limit_error" } }],
      /rate limit/,
    ],
    [
      [start, ...calls("toolu_1", click, 1, "shell"), ...ends("tool_use")],
      /Unsupported tool/,
    ],
    [
      [
        start,
        ...calls("toolu_1", click),
        ...block(2, { type: "fallback" }),
        ...ends("tool_use"),
      ],
      /invalid response/,
    ],
  ]) {
    const run = client([stream(...reply), stream(...reply)]);
    await run.client.ask("Click the button");
    assert.deepEqual(run.acted, [], String(expected));
    assert.match(run.errors[0], expected);
  }
});

test("a cut-off reply is asked for once more", async () => {
  const run = client([
    stream(start, ...calls("toolu_1", click), ...ends("max_tokens")),
    stream(start, ...says("Which button?"), ...ends("end_turn")),
  ]);
  await run.client.ask("Click the button");
  assert.deepEqual(run.done, ["Which button?"]);
  assert.match(
    run.bodies[1].messages[0].content.at(-1).text,
    /Nothing ran in your last call/,
  );
});

test("only models that see are offered, and a key is checked first", async () => {
  const sees = (supported) => ({ image_input: { supported } });
  assert.deepEqual(
    await anthropicModels("sk-ant-x", async (url, init) => {
      assert.equal(url, "https://api.anthropic.com/v1/models?limit=1000");
      assert.equal(init.headers["x-api-key"], "sk-ant-x");
      return Response.json({
        data: [
          { id: "claude-opus-5-6", capabilities: sees(true) },
          { id: "claude-words", capabilities: sees(false) },
          { id: "claude-unknown" },
        ],
      });
    }),
    [{ id: "claude-opus-5-6" }],
  );
  await checkKey("anthropic", "claude-opus-5-6", "sk-ant-x", async (url, i) => {
    assert.equal(url, "https://api.anthropic.com/v1/models/claude-opus-5-6");
    assert.equal(i.headers["anthropic-version"], "2026-10-21");
    assert.equal(i.headers.Authorization, undefined);
    return Response.json({});
  });
  assert.deepEqual(recognize("sk-ant-api03-abc"), { service: "Anthropic" });
  const storage = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(s),
  };
  const save = (provider, key) =>
    saveConfig(
      {},
      { provider, model: defaults[provider], key, preferences: "" },
      storage,
      {},
    );
  assert.throws(() => save("openai", "sk-ant-x"), /Choose Anthropic/);
  assert.throws(() => save("anthropic", "sk-or-x"), /sk-ant-/);
  assert.ok(save("anthropic", "sk-ant-x").anthropicSecret);
});
