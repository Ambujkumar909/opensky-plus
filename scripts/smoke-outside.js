const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");
const { createInterface } = require("node:readline");

// Drive the running app through the real go-between, as Claude Code would.
module.exports = async ({ dir, run, until, prefs }) => {
  const file = path.join(dir, "control.json");
  assert(!existsSync(file), "Nothing listens before somebody turns it on");
  await run('sky.invoke("set", "outside", true)');
  await until(() => existsSync(file), "the control channel");
  const child = spawn(
    process.execPath,
    [path.join(__dirname, "../app/headless/index.js"), "mcp"],
    {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", JARVIS_DATA_DIR: dir },
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  try {
    const answers = new Map();
    createInterface({ input: child.stdout }).on("line", (line) => {
      const { id, result, error } = JSON.parse(line);
      answers.set(id, result ?? error);
    });
    let id = 0;
    const call = async (name, args = {}) => {
      const mine = ++id;
      child.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: mine,
          method: "tools/call",
          params: { name: "jarvis_" + name, arguments: args },
        }) + "\n",
      );
      await until(() => answers.has(mine), "an answer from " + name, 20);
      const { content, isError } = answers.get(mine);
      const [{ text }, picture] = content;
      return { text, isError, picture };
    };
    const seen = await call("observe");
    assert(!seen.isError, seen.text);
    assert.equal(seen.picture.mimeType, "image/jpeg");
    assert(seen.picture.data.length > 1000);
    assert.equal(JSON.parse(seen.text).mode, "background");
    const mark = {
      action: "label",
      x: 500,
      y: 500,
      text: "Here",
      effect: "none",
    };
    const done = await call("act", { steps: [mark] });
    assert.deepEqual([done.isError, done.text], [undefined, "Executed"]);
    // The person's own request takes the screen back at once.
    const task = JSON.parse(
      (await call("run_task", { text: "1. label One\n2. label Two" })).text,
    );
    await until(
      async () => {
        const { text } = await call("tasks");
        const own = JSON.parse(text).filter((one) => /^label/.test(one.text));
        return (
          own.length >= 2 && own.every((one) => one.outcome === "completed")
        );
      },
      "both tasks to end",
      20,
    );
    const { text } = await call("task_status", { id: task.task_id });
    assert.equal(JSON.parse(text).text, "label One");
    assert.equal((await call("act", { steps: [mark] })).isError, true);
    const bolder = await call("set_mode", { mode: "drive" });
    assert.match(bolder.text, /Only the person/);
    await call("stop");
  } finally {
    child.kill();
  }
  await run('sky.invoke("set", "outside", false)');
  await until(() => !existsSync(file), "the control channel to close");
  assert.equal((await prefs()).outside, false);
  console.log("Another program sees, marks and asks through the go-between");
};
