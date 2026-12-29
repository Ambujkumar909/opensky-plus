const assert = require("node:assert/strict");

// Open the real Settings and History windows and every page in them.
module.exports = async ({ app, BrowserWindow, run, until }) => {
  const find = (name) =>
    BrowserWindow.getAllWindows().find(
      (win) =>
        !win.isDestroyed() &&
        new URL(win.webContents.getURL() || "about:blank").pathname.endsWith(
          "/" + name + ".html",
        ),
    );
  const problems = [];
  app.on("web-contents-created", (_, contents) =>
    contents.on("console-message", ({ level, message }) => {
      if (level === "error") problems.push(message);
    }),
  );
  for (const [name, width] of [
    ["settings", 860],
    ["history", 900],
  ]) {
    await run(`sky.invoke("box", ${JSON.stringify(name)})`);
    await until(() => find(name)?.isVisible(), "the " + name + " window");
    const win = find(name);
    assert.deepEqual(win.getContentSize(), [width, 600]);
    const inside = (code) => win.webContents.executeJavaScript(code);
    const ready =
      name === "settings" ? 'page === "general"' : "!!list.isConnected";
    const end = Date.now() + 5000;
    while (!(await inside(ready))) assert(Date.now() < end, name + " is empty");
    if (name === "settings")
      for (const pane of await inside("Object.keys(panes)")) {
        const [text, wide, mute] = await inside(`(() => {
          go(${JSON.stringify(pane)});
          return [
            panel.innerText,
            panel.scrollWidth - panel.clientWidth,
            [...document.querySelectorAll("button")].filter(
              (b) => !b.innerText.trim() && !b.ariaLabel).length,
          ];
        })()`);
        assert(text.trim().split("\n").length > 3, pane + " is empty");
        assert(wide <= 0, pane + " is too wide");
        assert.equal(mute, 0, pane + " has a button without a name");
      }
    else {
      assert((await inside("tasks.length")) > 0, "The history has no tasks");
      assert.match(
        await inside('$("detail").innerText'),
        /workflow|scroll|label/i,
      );
    }
    // A setting changed in one window shows in the other.
    if (name === "settings") {
      await inside('set("mode", "guide")');
      await until(
        async () => await run('prefs.mode === "guide"'),
        "the bar to hear about it",
      );
      await inside('set("mode", "act")');
    }
    win.close();
    await until(() => !find(name), "the " + name + " window to close");
  }
  assert.deepEqual(problems, []);
  console.log("Settings and History windows, every page passed");
};
