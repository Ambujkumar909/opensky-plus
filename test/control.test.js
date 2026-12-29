const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { PassThrough } = require("node:stream");
const { Control, tasksIn } = require("../app/control");
const { Outside } = require("../app/outside");
const { ask, handle, serve, serveHttp, tools } = require("../app/headless/mcp");
const cli = require("../app/headless/cli");

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test("only somebody with the key gets an answer, and only to known requests", async (t) => {
  const file = path.join(folder(t), "control.json");
  const calls = [];
  const control = new Control({
    file,
    ops: {
      echo: (args) => (calls.push(args), args),
      fail: () => {
        throw Error("Busy now");
      },
      none() {},
    },
  });
  await control.start();
  t.after(() => control.stop());
  assert.deepEqual(await ask("echo", { a: "é\n🙂" }, file), { a: "é\n🙂" });
  assert.equal(await ask("none", {}, file), null);
  await assert.rejects(ask("fail", {}, file), /Busy now/);
  for (const op of ["constructor", "__proto__", "toString", "", null, 4])
    await assert.rejects(ask(op, {}, file), /Unknown request/, String(op));
  const { address, token } = JSON.parse(fs.readFileSync(file, "utf8"));
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.dirname(address)).mode & 0o777, 0o700);
  }
  const raw = async (text) => {
    const socket = net.connect(address, () => socket.write(text));
    let reply = "";
    socket.setEncoding("utf8").on("data", (part) => (reply += part));
    socket.on("error", () => {});
    await once(socket, "close");
    return reply;
  };
  const before = calls.length;
  for (const [key, value] of [
    ["token", undefined],
    ["token", ""],
    ["token", token.slice(1)],
    ["token", token + "0"],
    ["token", [token]],
    ["token", { length: 64 }],
  ])
    assert.match(
      await raw(JSON.stringify({ op: "echo", [key]: value }) + "\n"),
      /Not allowed/,
    );
  assert.match(await raw("null\n"), /error/);
  assert.match(await raw("{]\n"), /error/);
  // A web page that finds the port or the pipe sends this.
  assert.match(await raw("POST / HTTP/1.1\r\n\r\n"), /error/);
  assert.equal(await raw("x".repeat((1 << 20) + 10)), "");
  assert.equal(calls.length, before);
  control.stop();
  assert.equal(fs.existsSync(file), false);
  await assert.rejects(ask("echo", {}, file), /isn’t reachable/);
});

test("a crowd of programs, in pieces and leaving early, each gets its own answer", async (t) => {
  const file = path.join(folder(t), "control.json");
  const control = new Control({ file, ops: { echo: async (args) => args } });
  await control.start();
  t.after(() => control.stop());
  // Starting twice must not leave a second one open.
  const { server } = control;
  await control.start();
  assert.equal(control.server, server);
  const { address, token } = JSON.parse(fs.readFileSync(file, "utf8"));
  await Promise.all(
    Array.from({ length: 150 }, async (_, id) => {
      const socket = net.connect(address).setEncoding("utf8");
      socket.on("error", () => {});
      await once(socket, "connect");
      const line = JSON.stringify({ token, op: "echo", args: { id } }) + "\n";
      const middle = 1 + ((id * 7) % (line.length - 1));
      socket.write(line.slice(0, middle));
      // Every third one goes away in the middle of its question.
      if (id % 3 === 0) return socket.destroy();
      await new Promise(setImmediate);
      let reply = "";
      socket.on("data", (part) => (reply += part));
      socket.write(line.slice(middle));
      await once(socket, "end");
      assert.deepEqual(JSON.parse(reply), { value: { id } });
    }),
  );
  control.stop();
  if (process.platform !== "win32")
    assert.equal(fs.existsSync(path.dirname(address)), false);
});

test("a list of tasks is one line for each, and nothing else", () => {
  const list = (text) => tasksIn(text).tasks;
  assert.deepEqual(list("1. Open Notes\n2) Type hi\n\n- Save it"), [
    "Open Notes",
    "Type hi",
    "Save it",
  ]);
  for (const one of [
    "Open Notes",
    "1. Only this",
    "Write this list:\n1. milk\n2. eggs",
    "1. milk\nand more\n2. eggs",
    "3.5 is a number\n4.5 too",
  ])
    assert.deepEqual(list(one), [one]);
  assert.deepEqual(tasksIn("- A\n- B, keep going if one fails"), {
    tasks: ["A", "B"],
    keep: true,
  });
  assert.deepEqual(tasksIn("- A\n- B\nKeep going if one fails."), {
    tasks: ["A", "B"],
    keep: true,
  });
  assert.equal(tasksIn("- A\n- B").keep, false);
  // Freefall's headings and checklists.
  assert.deepEqual(list("Do these:\n- A\n- B"), ["A", "B"]);
  assert.deepEqual(list("To-dos:\n- [ ] A\n- [x] B"), ["A"]);
  assert.deepEqual(list("- [x] A\n- [X] B"), []);
  for (const one of ["Steps:\n1. A\n2. B", "In Mail:\n- A\n- B"])
    assert.deepEqual(list(one), [one]);
});

const picture = (n) =>
  "data:image/jpeg;base64," + Buffer.from("p" + n).toString("base64");
function session(patience, more = {}) {
  const log = { acts: [], ends: [] };
  let frames = 0;
  const client = new Outside(
    "",
    {
      arm() {},
      cancel() {},
      status() {},
      working: () => false,
      frame: async () => picture(++frames),
      bind: (frame) => async (steps) => {
        log.acts.push([frame, steps]);
        return more.result ?? "";
      },
      done: (text) => log.ends.push(["done", text]),
      error: (text) => log.ends.push(["error", text]),
      ...more,
    },
    patience,
  );
  const over = client.ask("Another program");
  return { client, log, over };
}
const click = { action: "click", x: 5, y: 6, effect: "none" };

test("another program sees a picture, and its steps go with that picture", async () => {
  const { client, log, over } = session();
  const first = await client.look();
  assert.equal(first.image, picture(1));
  assert.equal(await client.look(), first, "looking twice sends nothing");
  assert.equal(await client.give([click]), "Executed");
  assert.deepEqual(log.acts, [[picture(1), [click]]]);
  assert.equal((await client.look()).image, picture(2));
  client.end();
  await over;
  assert.deepEqual(log.ends, [["done", "Done"]]);
  assert.equal(await client.look(), null);
  await assert.rejects(client.give([click]), /Look at the screen first/);
});

test("wrong steps from another program run nothing and can be corrected once", async () => {
  const { client, log, over } = session();
  await client.look();
  const said = await client.give([{ action: "explode" }]);
  assert.match(said, /Nothing ran/);
  assert.deepEqual(log.acts, []);
  assert.equal(await client.give([click]), "Executed");
  await client.give("not steps");
  // The second one in a row ends it.
  await client.give(Array(40).fill(click));
  await over;
  assert.equal(log.acts.length, 1);
  assert.equal(log.ends[0][0], "error");
});

test("a program that goes away, a Stop and a problem all end the session", async (t) => {
  const gone = session(30);
  await gone.client.look();
  await gone.over;
  assert.deepEqual(gone.log.ends, [["done", "Done"]]);

  const stopped = session();
  await stopped.client.look();
  const waiting = stopped.client.look();
  stopped.client.close();
  await stopped.over;
  assert.notEqual(await waiting, null);
  assert.equal(await stopped.client.look(), null);
  assert.deepEqual(stopped.log.ends, []);

  const blocked = session(undefined, {
    bind: () => async () => {
      throw Error("Paused · You took control");
    },
  });
  await blocked.client.look();
  assert.equal(await blocked.client.give([click]), "Paused · You took control");
  assert.deepEqual(blocked.log.ends, [["error", "Paused · You took control"]]);
});

test("the go-between speaks the protocol and passes calls on", async () => {
  const sent = [];
  const request = async (op, args) => {
    sent.push([op, args]);
    if (op === "observe")
      return { image: picture(1), mode: "act", state: "idle", tasks: [] };
    if (op === "stop") throw Error("Busy");
    return { task_id: 7 };
  };
  const call = (name, args) =>
    handle(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      },
      request,
    );
  const seen = (await call("jarvis_observe")).result.content;
  assert.equal(JSON.parse(seen[0].text).mode, "background");
  assert.deepEqual(seen[1], {
    type: "image",
    data: Buffer.from("p1").toString("base64"),
    mimeType: "image/jpeg",
  });
  await call("jarvis_run_task", { text: "x", mode: "dry-run" });
  assert.deepEqual(sent.at(-1), ["run_task", { text: "x", mode: "rehearse" }]);
  assert.equal((await call("jarvis_stop")).result.isError, true);
  for (const name of ["observe", "jarvis_toString", "jarvis___proto__", "x"])
    assert.equal((await call(name)).error.code, -32602, name);
  assert.equal(await handle({ method: "notifications/initialized" }), null);
  assert.equal(
    (await handle({ id: "a", method: "resources/list" })).error.code,
    -32601,
  );
  const { result } = await handle({
    id: 0,
    method: "initialize",
    params: { protocolVersion: "1999-01-01" },
  });
  assert.equal(result.protocolVersion, "2025-11-25");
  assert.equal(tools.length, 9);
  for (const { name, description, inputSchema } of tools) {
    assert.match(name, /^jarvis_[a-z_]+$/);
    assert(description.length > 10 && inputSchema.type === "object");
  }
});

test("a slow call doesn't hold up the next, and each gets its own answer", async () => {
  const input = new PassThrough();
  const output = new PassThrough().setEncoding("utf8");
  const slow = Promise.withResolvers();
  const over = serve({
    input,
    output,
    request: (op) => (op === "tasks" ? slow.promise : "now"),
  });
  const call = (id, name) =>
    input.write(
      JSON.stringify({ id, method: "tools/call", params: { name } }) + "\n",
    );
  const ids = [];
  output.on("data", (line) => ids.push(JSON.parse(line).id));
  call(1, "jarvis_tasks");
  call(2, "jarvis_stop");
  while (!ids.length) await new Promise(setImmediate);
  assert.deepEqual(ids, [2]);
  input.end();
  slow.resolve([]);
  assert.equal(await over, 0);
  while (ids.length < 2) await new Promise(setImmediate);
  assert.deepEqual(ids, [2, 1]);
});

test("over HTTP it stays on this computer and wants the key", async (t) => {
  const token = "k".repeat(40);
  for (const [where, key] of [
    ["0.0.0.0:8766", token],
    ["localhost:8766", token],
    ["127.0.0.1:99999", token],
    ["127.0.0.1:0", "short"],
    ["127.0.0.1:0", ""],
  ])
    assert.throws(() => serveHttp(where, { env: { JARVIS_MCP_TOKEN: key } }));
  const server = await serveHttp("127.0.0.1:0", {
    env: { JARVIS_MCP_TOKEN: token },
    request: async () => "ok",
  });
  t.after(() => server.close());
  assert.equal(server.address().address, "127.0.0.1");
  const url = "http://127.0.0.1:" + server.address().port + "/mcp";
  const post = (body, authorization = "Bearer " + token) =>
    fetch(url, { method: "POST", body, headers: { authorization } });
  const ping = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" });
  assert.deepEqual((await (await post(ping)).json()).result, {});
  assert.equal((await post(ping, "Bearer " + token.slice(1))).status, 401);
  assert.equal((await post(ping, "")).status, 401);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post('{"method":"notifications/x"}')).status, 202);
  const headers = { authorization: "Bearer " + token };
  assert.equal((await fetch(url, { headers })).status, 405);
  assert.equal(
    (await fetch(url + "x", { method: "POST", headers })).status,
    404,
  );
});

test("speech models can be listed, added and removed from the command line", async (t) => {
  const { tools: own } = require("../app/headless/tools");
  const lines = [];
  let fails;
  const run = (...args) => {
    lines.length = 0;
    return own["speech-model"](args, {
      print: (line) => lines.push(line),
      env: { JARVIS_DATA_DIR: dir },
      get: async (file, place, { progress }) => {
        if (fails) throw Object.assign(Error("x"), { kind: "stopped" });
        progress(file.size);
        fs.mkdirSync(path.dirname(place), { recursive: true });
        fs.closeSync(fs.openSync(place, "w"));
        fs.truncateSync(place, file.size);
      },
    });
  };
  const dir = folder(t);
  assert.equal(await run(), 0);
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^parakeet missing 672 MB$/);
  fails = true;
  assert.equal(await run("install", "small"), 1);
  assert.equal(lines.at(-1), "small stopped");
  fails = false;
  assert.equal(await run("install", "small"), 0);
  assert.equal(lines.at(-1), "small ready");
  assert.equal(await run("remove", "small"), 0);
  assert.equal(lines.at(-1), "small missing");
  for (const wrong of [["install"], ["install", ".."], ["keep", "small"]])
    await assert.rejects(run(...wrong), { exit: 2 });
});
test("doctor, replay and bench answer from this computer", async (t) => {
  const dir = folder(t);
  const run = async (argv, more) => {
    const stdout = new PassThrough().setEncoding("utf8");
    const stderr = new PassThrough().setEncoding("utf8");
    const code = await cli.main({
      argv,
      env: { JARVIS_DATA_DIR: dir },
      stdout,
      stderr,
      createScreen: () => ({ frame: async () => picture(1) }),
      reach: async () => [],
      ...more,
    });
    return [code, (stdout.read() || "") + (stderr.read() || "")];
  };
  let [code, said] = await run(["doctor"]);
  assert.equal(code, 0);
  assert.match(said, /✓ Screen: a picture in \d+ ms/);
  assert.match(said, /✓ The app: open/);
  [code, said] = await run(["doctor"], {
    createScreen: () => ({
      frame: async () => {
        throw Error("No access");
      },
    }),
  });
  assert.equal(code, 1);
  assert.match(said, /✕ Screen: No access/);
  [code, said] = await run(["bench", "-n", "3"]);
  assert.equal(code, 0);
  assert.match(said, /3 pictures: median/);
  assert.equal((await run(["bench", "-n", "0"]))[0], 2);
  assert.equal((await run(["bench", "--what"]))[0], 2);
  assert.equal((await run(["replay"]))[0], 2);
  fs.writeFileSync(
    path.join(dir, "history.json"),
    JSON.stringify([
      {
        at: 1e12,
        text: "Hi \u001b[31mred",
        mode: "act",
        how: "done",
        ms: 900,
        steps: [
          { action: "open", what: "Calculator", ms: 300, think: 500, see: 90 },
        ],
      },
    ]),
  );
  [code, said] = await run(["replay"]);
  assert.equal(code, 0);
  assert.match(said, /1 +90 +410 +300 +0 +open Calculator/);
  assert(!said.includes("\u001b"), "a request can't color the terminal");
});
