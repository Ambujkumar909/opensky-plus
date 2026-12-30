const test = require("node:test");
const assert = require("node:assert/strict");
const { InstalledApps, find } = require("../app/installed-apps");
const web = require("../app/web-apps");
const { answers, missing, unasked } = require("../app/halt");
const { local, openName, validate } = require("../app/commands");

const list = (...names) => names.map((name) => ({ name, id: name }));
const opens = (apps, name) => find(apps, name).app?.name;
const likes = (apps, name) => find(apps, name).like.map((app) => app.name);

test("an app opens by its name, also without its maker, its year or its marks", () => {
  const apps = list(
    "Microsoft Edge",
    "Microsoft Office Word 2026",
    "Adobe Photoshop 2026",
    "Notepad++",
    "7-Zip File Manager",
    "Visual Studio Code",
    "Grand Theft Auto V",
    "Python 3.14 (64-bit)",
    "Pokémon™ Café",
    "Zoom Workplace",
  );
  for (const [asked, name] of [
    ["edge", "Microsoft Edge"],
    ["Word", "Microsoft Office Word 2026"],
    ["photoshop", "Adobe Photoshop 2026"],
    ["Adobe Photoshop", "Adobe Photoshop 2026"],
    ["notepad++", "Notepad++"],
    ["notepad plus plus", "Notepad++"],
    ["vs code", "Visual Studio Code"],
    ["python", "Python 3.14 (64-bit)"],
    ["pokemon cafe", "Pokémon™ Café"],
    ["the zoom workplace app", "Zoom Workplace"],
    ["zoom workplace app", "Zoom Workplace"],
  ])
    assert.equal(opens(apps, asked), name, asked);
  // Close isn't the same. It's only a question.
  assert.equal(opens(apps, "zoom"), undefined);
  assert.deepEqual(likes(apps, "zoom"), ["Zoom Workplace"]);
  assert.deepEqual(likes(apps, "photoshp"), ["Adobe Photoshop 2026"]);
  assert.deepEqual(likes(apps, "notepad"), ["Notepad++"]);
  assert.deepEqual(find(apps, "whatsapp"), { like: [] });
  assert.deepEqual(find(apps, "  "), { like: [] });
});

test("several apps with the same name open none of them", () => {
  const apps = list(
    "Steam",
    "Adobe Reader",
    "Foxit Reader",
    "FIFA 23",
    "FIFA 24",
  );
  assert.equal(opens(apps, "reader"), "Adobe Reader");
  assert.deepEqual(likes(apps, "fifa"), ["FIFA 23", "FIFA 24"]);
  assert.equal(opens(apps, "fifa 24"), "FIFA 24");
  const two = list("Google Mail", "Apple Mail");
  assert.equal(opens(two, "mail"), undefined);
  assert.deepEqual(likes(two, "mail"), ["Google Mail", "Apple Mail"]);
});

// A PC with one app from each place where Windows can keep one.
function pc({ rows, files = {}, added = [], fails } = {}) {
  const calls = [];
  let at = 0;
  const apps = new InstalledApps({
    env: {
      SystemRoot: "C:\\Windows",
      ProgramData: "C:\\ProgramData",
      APPDATA: "C:\\Me",
      PUBLIC: "C:\\Public",
    },
    desktop: () => "C:\\Me\\Desktop",
    exists: () => true,
    added: () => added,
    now: () => at,
    shortcuts: (folder) =>
      Object.keys(files).filter((file) => file.startsWith(folder + "\\")),
    target: (file) => files[file],
    text: (file) => files[file],
    run: async (...args) => {
      calls.push(args);
      if (fails) throw Error("off");
      return { stdout: "\uFEFF" + JSON.stringify(rows) };
    },
  });
  return { apps, calls, wait: (ms) => (at += ms) };
}
const rows = [
  { from: "start", name: "WhatsApp", id: "5319275A.WhatsAppDesktop_x!App" },
  { from: "start", name: "Gmail", id: "Chrome._crx_abc" },
  { from: "start", name: "Contoso Help", id: "Contoso.Help" },
  { from: "start", name: "Contoso on the web", id: "https://contoso.com" },
  { from: "path", name: "obs64.exe", file: '"C:\\OBS\\obs64.exe"' },
  { from: "installed", name: "Hades", file: "", key: "Steam App 1145360" },
  { from: "installed", name: "Tool", file: "C:\\Tool\\tool.exe,0", key: "x" },
  { from: "installed", name: "Old", file: "C:\\Old\\unins000.exe", key: "y" },
  { from: "installed", name: "Icon", file: "C:\\Icon\\icon.ico", key: "z" },
];
const menu = "C:\\Me\\Microsoft\\Windows\\Start Menu\\Programs\\";

test("apps are found in every place where Windows keeps them", async () => {
  const { apps, calls } = pc({
    rows,
    files: {
      [menu + "Discord\\Discord.lnk"]: "C:\\Me\\Discord\\Update.exe",
      [menu + "Obsidian.lnk"]: "C:\\Me\\Obsidian\\Obsidian.exe",
      [menu + "Uninstall Obsidian.lnk"]: "C:\\Me\\Obsidian\\Uninstall.exe",
      "C:\\Me\\Desktop\\Blender.lnk": "C:\\Blender\\blender.exe",
      "C:\\Me\\Desktop\\Taxes.lnk": "C:\\Me\\taxes.xlsx",
      "C:\\Me\\Desktop\\Celeste.url":
        "[InternetShortcut]\r\nURL=steam://rungameid/504230\r\n",
      "C:\\Public\\Desktop\\Offer.url":
        "[InternetShortcut]\nURL=https://ads.example.com",
    },
    added: [{ name: "My Tool", file: "D:\\portable\\mine.exe" }],
  });
  await apps.refresh();
  assert.equal(apps.complete, true);
  assert.deepEqual(
    apps.list.map(({ name }) => name).sort(),
    [
      "Blender",
      "Celeste",
      "Gmail",
      "Hades",
      "My Tool",
      "Obsidian",
      "Tool",
      "WhatsApp",
      "obs64",
    ]
      .concat("Discord")
      .sort(),
  );
  const [file, args, options] = calls[0];
  assert.equal(
    file,
    "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
  );
  assert.equal(args.at(-1).includes('"'), false);
  assert.equal(options.shell, undefined);
  const one = async (name) => (await apps.look(name)).app;
  assert.equal((await one("celeste")).address, "steam://rungameid/504230");
  assert.equal((await one("hades")).address, "steam://rungameid/1145360");
  assert.equal((await one("my tool")).run, "D:\\portable\\mine.exe");
  assert.equal((await one("tool")).run, "C:\\Tool\\tool.exe");
});

test("a new app is found without a restart, and a missing one says so honestly", async () => {
  const { apps, calls, wait } = pc({ rows: [...rows] });
  assert.equal((await apps.look("Krita")).app, undefined);
  assert.equal(calls.length, 1);
  apps.run = async () => ({
    stdout: JSON.stringify([
      ...rows,
      { from: "start", name: "Krita", id: "k" },
    ]),
  });
  wait(6000);
  assert.equal((await apps.look("Krita")).app.name, "Krita");
  // Without Windows' own answer, nobody can say that it isn't there.
  const off = pc({ fails: true });
  const result = await off.apps.look("Krita");
  assert.equal(off.apps.complete, false);
  const tr = (text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
  const said = (complete) =>
    missing("krita", { ...result, complete }, tr).notice.title;
  assert.equal(said(off.apps.complete), "Couldn’t find Krita");
  assert.equal(said(true), "Krita isn’t installed");
});

test("the browsers are the ones that Windows has registered and that are there", async () => {
  const row = (name, file) => ({ from: "browser", name, file });
  const { apps } = pc({
    rows: [
      ...rows,
      row("Microsoft Edge", '"C:\\Edge\\msedge.exe"'),
      row("Microsoft Edge", '"C:\\Edge\\msedge.exe"'),
      row("Mozilla Firefox", "C:\\Fox\\firefox.exe"),
      row("Internet Explorer", "C:\\IE\\iexplore.exe"),
      row("", '"C:\\None\\none.exe"'),
      row("Script", "powershell -c evil"),
      row("Up", '"C:\\Edge\\..\\evil.exe"'),
    ],
  });
  await apps.refresh();
  assert.deepEqual(apps.browsers, [
    { name: "Microsoft Edge", run: "C:\\Edge\\msedge.exe" },
    { name: "Mozilla Firefox", run: "C:\\Fox\\firefox.exe" },
  ]);
  // They aren't apps with two names. “Open” has its own list.
  assert.equal(
    apps.list.some(({ name }) => /edge/i.test(name)),
    false,
  );
  // When Windows doesn't answer, the ones from before stay.
  apps.run = async () => Promise.reject(Error("no"));
  await apps.refresh();
  assert.equal(apps.browsers.length, 2);
});

test("a real Windows PC lists its apps and browsers", async (t) => {
  if (process.platform !== "win32") return t.skip("only on Windows");
  const apps = new InstalledApps({});
  await apps.refresh();
  assert.equal(apps.complete, true);
  const names = apps.list.map(({ name }) => name);
  t.diagnostic(`${names.length} apps: ${names.join(", ")}`);
  t.diagnostic(JSON.stringify(apps.browsers));
  assert.ok(names.length > 10);
  assert.ok(apps.browsers.some(({ name }) => name === "Microsoft Edge"));
  for (const { run } of apps.browsers) assert.match(run, /^[A-Z]:\\.+\.exe$/i);
  // It opens by the name that people say.
  assert.match((await apps.look("edge")).app.name, /Edge/);
});

test("an app's name can't smuggle in a path, a command or an address", () => {
  for (const text of [
    "C:\\Windows\\cmd.exe",
    "..\\x",
    "/bin/sh",
    "a | b",
    'x" & del',
    "youtube.com",
  ])
    assert.throws(
      () => validate([{ action: "open", text }], "win32"),
      /Unsupported/,
      text,
    );
  for (const text of ["Obsidian", "Notepad++", "Battle.net", "Left 4 Dead 2"])
    assert.doesNotThrow(() => validate([{ action: "open", text }], "win32"));
  // Elsewhere only the listed ones can open.
  assert.throws(() =>
    validate([{ action: "open", text: "Obsidian" }], "linux"),
  );
  assert.equal(openName("open obsidian").name, "obsidian");
  for (const text of ["open obsidian and write hi", "open it in edge"])
    assert.equal(openName(text), null);
  assert.deepEqual(local("open whatsapp in edge", "en", "win32"), {
    action: "open",
    text: "whatsapp",
    browser: "edge",
  });
});

test("only the person's own words ask for a browser", () => {
  for (const [text, asks] of [
    ["message Priya on WhatsApp", false],
    ["find cheap flights to Goa", false],
    ["work on the edge case", false],
    ["send mail to a@b.com", false],
    ["open notes.md", false],
    ["edit report.docx", false],
    ["what’s the weather", false],
    ["message Priya on WhatsApp in Edge", true],
    ["open Edge and message Priya", true],
    ["open example.com", true],
    ["open the link in this message", true],
    ["play lofi on YouTube", true],
    ["search the web for shoes", true],
    ["在浏览器里打开", true],
  ])
    assert.equal(web.asksWeb(text), asks, text);
  const step = { action: "open", text: "https://web.whatsapp.com/" };
  const said = (text, more) => ({
    request: { text, ...more },
    front: "word.exe",
  });
  assert.equal(unasked(step, said("message Priya on WhatsApp")), true);
  assert.equal(
    unasked(step, said("message Priya on WhatsApp", { browser: "edge" })),
    false,
  );
  assert.equal(
    unasked({ action: "open", text: "mailto:a@b.com" }, said("write to Sam")),
    false,
  );
});

test("a site has one fixed address, and nothing else does", () => {
  for (const [name, address] of [
    ["YouTube", "https://www.youtube.com/"],
    ["gmail", "https://mail.google.com/"],
    ["Make My Trip", "https://www.makemytrip.com/"],
    ["booking.com", undefined],
    ["youtube music", undefined],
    ["obsidian", undefined],
  ])
    assert.equal(web.siteCalled(name), address, name);
});

test("the words after a stop go on with the same request, and only for a while", () => {
  const last = { text: "message Priya", name: "whatsapp", at: 0 };
  for (const [said, browser] of [
    ["open it in Edge", "edge"],
    ["then open in edge", "edge"],
    ["Yes, open Edge.", "edge"],
    ["ok use Chrome", "chrome"],
    ["use the browser", "browser"],
    ["Yes, open Firefox", "firefox"],
    ["open it in Brave", "brave"],
  ])
    assert.equal(answers(said, last, 1000)?.browser, browser, said);
  for (const said of ["open Edge and search for cats", "yes", "never mind"])
    assert.equal(answers(said, last, 1000), null, said);
  assert.equal(answers("open it in Edge", last, 6 * 60000), null);
  assert.equal(web.browserIn("find shoes in Opera"), "opera");
  assert.equal(web.browserIn("a story with a brave knight"), null);
  assert.equal(web.browserIn("a singer in the opera"), null);
  const meant = {
    text: "open obsidain",
    name: "obsidain",
    meant: "Obsidian",
    at: 0,
  };
  assert.equal(answers("yes please", meant, 1000).meant, "Obsidian");
});

test("a chat in a browser is known by its window title", () => {
  for (const title of [
    "(3) WhatsApp - Personal - Microsoft\u200b Edge",
    "WhatsApp Web - Google Chrome",
    "Chat | Priya | Microsoft Teams - Google Chrome",
  ])
    assert.equal(web.chatIn(title), true, title);
  for (const title of ["WhatsApp help | Blog - Google Chrome", "", undefined])
    assert.equal(web.chatIn(title), false, title);
});

test("Enter in a chat asks before it sends, in the app and in a browser", () => {
  const { cost } = require("../app/controls/cost");
  const enter = { action: "press", text: "enter", effect: "none" };
  const ask = (app) => cost(enter, { app, platform: "win32" });
  assert.equal(ask({ id: "msedge.exe", chat: true }), "send");
  assert.notEqual(ask({ id: "msedge.exe", chat: false }), "send");
  // A search box in the same window is only a question too many.
  assert.equal(ask({ id: "WhatsApp.exe" }), "send");
});
