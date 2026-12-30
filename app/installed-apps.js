// Every app on this PC that Windows lists somewhere, found by the name that
// people call it. The list stays on this computer. An AI only ever hears about
// the one app that somebody asked for.
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const { win32: path } = require("node:path");
const { promisify } = require("node:util");

// The Start menu has normal programs, Store apps, sites that Edge or Chrome
// installed as apps, and most games. The registry knows some programs that
// never got a shortcut. Only names and places are read.
// No double quotes, so that nothing changes on the way to PowerShell.
const script = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$found = @(Get-StartApps | ForEach-Object { @{ from = 'start'; name = $_.Name; id = $_.AppID } })
foreach ($root in 'HKCU:', 'HKLM:') {
  foreach ($key in Get-ChildItem ($root + '\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths')) {
    $found += @{ from = 'path'; name = $key.PSChildName; file = [string]$key.GetValue('') }
  }
}
foreach ($root in 'HKCU:', 'HKLM:') {
  foreach ($key in Get-ChildItem ($root + '\SOFTWARE\Clients\StartMenuInternet')) {
    $command = $key.OpenSubKey('shell\open\command')
    if ($command) { $found += @{ from = 'browser'; name = [string]$key.GetValue(''); file = [string]$command.GetValue('') } }
  }
}
foreach ($root in 'HKCU:\SOFTWARE', 'HKLM:\SOFTWARE', 'HKLM:\SOFTWARE\WOW6432Node') {
  foreach ($app in Get-ItemProperty ($root + '\Microsoft\Windows\CurrentVersion\Uninstall\*')) {
    if ($app.DisplayName -and $app.SystemComponent -ne 1 -and -not $app.ParentKeyName) {
      $found += @{ from = 'installed'; name = $app.DisplayName; file = [string]$app.DisplayIcon; key = $app.PSChildName }
    }
  }
}
ConvertTo-Json -Compress -Depth 3 -InputObject @($found)`;

const clean = (name) =>
  typeof name === "string"
    ? name
        .replace(/[\p{Cc}\p{Cf}]/gu, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 100)
    : "";
// What people leave out or write in another way: accents, marks, dots.
const plain = (name) =>
  clean(name)
    .replace(/[™®©]/g, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
// “Adobe Photoshop 2026 (64-bit)” and “Photoshop” are the same app. A bare
// maker, such as “Microsoft”, isn't.
const makers =
  /^(?:the|microsoft|ms|google|adobe|apple|mozilla|jetbrains|oracle|autodesk|cisco)(?: office)? (?=\S)/;
// A year or “3.14” only says which version. A plain number can be another game.
const editions =
  /(?:[\s(]+(?:v?\d+(?:\.\d+)+|20[12]\d|x64|x86|(?:64|32)[- ]?bit|user|system|desktop|for windows)\)?)+\s*$/i;
function core(name) {
  const short = plain(clean(name).replace(editions, "")).replace(makers, "");
  return short || plain(name);
}
// It removes something, or it's help. Neither is the app itself.
const notApps =
  /\b(?:uninstall(?:er)?|readme|read me|release notes|license|licence|user guide|documentation|help|website|web site)\b/i;
const notProgram =
  /(?:^|[\\ _-])(?:unins\w*|uninst\w*|setup|install\w*|update\w*|crash\w*|helper)(?:\d*)\.exe$/i;

// How many letters differ, with two swapped ones as one mistake.
function mistakes(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return Infinity;
  let before = [],
    last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        last[j] + 1,
        row[j - 1] + 1,
        last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}

// Other names for the same thing that no rule would find.
const alsoCalled = {
  "vs code": "visual studio code",
  vscode: "visual studio code",
  vlc: "vlc media player",
  "file explorer": "explorer",
  cmd: "command prompt",
  ppt: "powerpoint",
  gta: "grand theft auto",
};

// `app` for the one that has this name. Otherwise nothing opens: `like` has the
// closest ones, for a question.
function find(apps, asked) {
  const wanted = plain(asked).replace(/ (?:app|application|program)$/, "");
  if (!wanted) return { like: [] };
  const names = new Set([wanted, plain(alsoCalled[wanted] ?? wanted)]);
  const known = apps.map((app) => ({
    app,
    full: plain(app.name),
    short: core(app.name),
  }));
  // The full name counts more than one without its maker or its year.
  for (const same of [
    ({ full }) => names.has(full),
    ({ short }) => [...names].some((name) => short === core(name)),
  ]) {
    const hits = known.filter(same);
    if (hits.length === 1) return { app: hits[0].app, like: [] };
    if (hits.length) return { like: hits.map(({ app }) => app).slice(0, 3) };
  }
  const has = (text, words) =>
    words.every((word) => ` ${text} `.includes(` ${word} `));
  const words = wanted.split(" ");
  const part = known.filter(({ full }) => has(full, words));
  if (part.length) return { like: part.map(({ app }) => app).slice(0, 3) };
  const most = wanted.length < 4 ? 0 : wanted.length < 8 ? 1 : 2;
  const near = known
    .map(({ app, full, short }) => ({
      app,
      off: Math.min(
        mistakes(wanted, full, most),
        mistakes(wanted, short, most),
        // “whats app”
        mistakes(wanted.replaceAll(" ", ""), short.replaceAll(" ", ""), most),
      ),
    }))
    .filter(({ off }) => off <= most)
    .sort((a, b) => a.off - b.off);
  return {
    like: near
      .filter(({ off }) => off === near[0].off)
      .map(({ app }) => app)
      .slice(0, 3),
  };
}

const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};
// An address that only a game launcher answers. Anything else in a shortcut to
// a web address is a site, not an app.
const launcher =
  /^(?:steam:\/\/rungameid\/\d+|com\.epicgames\.launcher:\/\/apps\/[\w%.-]+\?action=launch(?:&silent=true)?|uplay:\/\/launch\/\d+(?:\/\d+)?|goggalaxy:\/\/openGameView\/\d+)$/i;

// The files under a folder of shortcuts. A folder that can't be read is empty.
function shortcutsIn(folder, deep, read = fs.readdirSync) {
  const found = [];
  const look = (at, left) => {
    let entries = [];
    try {
      entries = read(at, { withFileTypes: true });
    } catch {}
    for (const entry of entries) {
      const file = path.join(at, entry.name);
      if (entry.isDirectory()) left && look(file, left - 1);
      else if (/\.(?:lnk|url|appref-ms)$/i.test(entry.name)) found.push(file);
    }
  };
  look(folder, deep ? 6 : 0);
  return found;
}

class InstalledApps {
  // `target` reads where a shortcut goes, and `added` has what people chose
  // themselves in Settings.
  constructor({
    env = process.env,
    run = promisify(execFile),
    target,
    desktop = () => "",
    added = () => [],
    exists = isFile,
    shortcuts = shortcutsIn,
    text = (file) => fs.readFileSync(file, "utf8").slice(0, 4096),
    now = Date.now,
  }) {
    Object.assign(this, { env, run, target, desktop, added, exists });
    Object.assign(this, { shortcuts, text, now });
    this.list = [];
    // The browsers that Windows knows, as {name, run}, for the one in Settings.
    this.browsers = [];
    this.at = -Infinity;
    // Whether Windows itself answered. Without it, “not installed” is a guess.
    this.complete = false;
  }
  folders() {
    const { ProgramData, APPDATA, PUBLIC } = this.env;
    const menu = "Microsoft\\Windows\\Start Menu\\Programs";
    return [
      APPDATA && [path.join(APPDATA, menu), true],
      ProgramData && [path.join(ProgramData, menu), true],
      this.desktop() && [this.desktop(), false],
      PUBLIC && [path.join(PUBLIC, "Desktop"), false],
    ].filter(Boolean);
  }
  shortcut(file, menu) {
    const name = clean(path.basename(file).replace(/\.[^.]+$/, ""));
    if (/\.url$/i.test(file)) {
      let href = "";
      try {
        href = /^URL=(.+?)\s*$/im.exec(this.text(file))?.[1] ?? "";
      } catch {}
      return launcher.test(href) ? { name, address: href } : null;
    }
    if (/\.lnk$/i.test(file)) {
      let to = "";
      try {
        to = this.target?.(file) ?? "";
      } catch {
        // Some shortcuts to Store apps can't be read this way.
      }
      // On the desktop there are also shortcuts to documents and folders.
      if (to ? !/\.(?:exe|msc|cpl)$/i.test(to) : !menu) return null;
      if (/[\\ ]unins\w*\.exe$/i.test(to)) return null;
      // Discord and Slack start through their own updater, which then leaves.
      return { name, file, exe: notProgram.test(to) ? "" : path.basename(to) };
    }
    return { name, file };
  }
  async read() {
    const listed = [];
    for (const [folder, menu] of this.folders())
      for (const file of this.shortcuts(folder, menu))
        listed.push(this.shortcut(file, menu));
    let rows = [];
    this.complete = false;
    try {
      const { stdout } = await this.powershell(script);
      rows = JSON.parse(stdout.replace(/^\uFEFF/, "") || "[]");
      this.complete = rows.some(({ from }) => from === "start");
    } catch {
      // The shortcuts alone still name most apps.
    }
    const program = (value) => {
      // “C:\\App\\app.exe,0” names an icon in the program.
      const file = String(value)
        .trim()
        .replace(/^"([^"]+)".*$/, "$1")
        .replace(/,-?\d+$/, "");
      return /^[a-z]:\\[^"<>|*?]+\.exe$/i.test(file) &&
        !file.split("\\").includes("..") &&
        !notProgram.test(file) &&
        this.exists(file)
        ? file
        : null;
    };
    // Internet Explorer is still registered, but it only opens Edge.
    const browsers = rows
      .filter(({ from }) => from === "browser")
      .map(({ name, file }) => ({ name: clean(name), run: program(file) }))
      .filter(({ name, run }) => name && run && !/iexplore/i.test(run));
    if (rows.length)
      this.browsers = [
        ...new Map(browsers.map((one) => [one.name, one])).values(),
      ];
    const rest = [];
    for (const { from, name, id, file, key } of rows) {
      if (from === "start" && typeof id === "string" && id.length < 1000)
        listed.push(
          launcher.test(id)
            ? { name: clean(name), address: id }
            : /^(?:https?|file):/i.test(id)
              ? null
              : { name: clean(name), id },
        );
      if (from === "installed" && /^Steam App \d+$/.test(key))
        rest.push({
          name: clean(name),
          address: "steam://rungameid/" + key.slice(10),
        });
      else if (from === "installed" && program(file))
        rest.push({ name: clean(name), run: program(file) });
      if (from === "path" && program(file))
        rest.push({
          name: clean(name).replace(/\.exe$/i, ""),
          run: program(file),
        });
    }
    // The same app is in several places. The Start menu's own name wins, and a
    // shortcut opens it the way its maker wanted. A program that is there
    // already doesn't come again under its file name.
    const list = [];
    const seen = new Set();
    const programs = new Set(
      listed.map((app) => app?.exe?.toLowerCase()).filter(Boolean),
    );
    const add = (app) => {
      const key = app && plain(app.name);
      if (!key || notApps.test(app.name) || seen.has(key)) return;
      seen.add(key);
      list.push(app);
    };
    listed.forEach(add);
    for (const app of rest)
      if (!app.run || !programs.has(path.basename(app.run).toLowerCase()))
        add(app);
    this.at = this.now();
    this.found = list.sort((a, b) => a.name.localeCompare(b.name));
    return this.merge();
  }
  // Their own choice comes first, also over an app with the same name.
  merge() {
    const own = this.added().map(({ name, file }) => ({
      name: clean(name),
      ...(/\.lnk$/i.test(file) ? { file } : { run: file }),
      own: true,
    }));
    const names = new Set(own.map(({ name }) => plain(name)));
    return (this.list = [
      ...own,
      ...(this.found ?? []).filter(({ name }) => !names.has(plain(name))),
    ]);
  }
  // Whether “open” and this name need no AI, from the list as it is.
  answers({ name, sure }) {
    return !!find(this.merge(), name).app || (sure && this.complete);
  }
  // What a program calls itself. “obs64.exe” is “OBS Studio”.
  async describe(file) {
    const own = path.basename(file).replace(/\.[^.]+$/, "");
    if (!/\.exe$/i.test(file)) return clean(own);
    const { stdout } = await this.powershell(
      "[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false; (Get-Item -LiteralPath $env:JARVIS_FILE).VersionInfo.FileDescription",
      { JARVIS_FILE: file },
    ).catch(() => ({ stdout: "" }));
    return clean(stdout) || clean(own);
  }
  powershell(command, env) {
    return this.run(
      path.join(
        this.env.SystemRoot,
        "System32\\WindowsPowerShell\\v1.0\\powershell.exe",
      ),
      ["-NoProfile", "-NonInteractive", "-Command", command],
      {
        windowsHide: true,
        timeout: 20000,
        maxBuffer: 16 * 1024 * 1024,
        ...(env && { env: { ...this.env, ...env } }),
      },
    );
  }
  // One of the browsers. It can have moved or be new, so a miss looks again.
  async browser(is) {
    const find = () =>
      this.browsers.find(({ name, run }) => is(name) && this.exists(run));
    return find() ?? (await this.refresh(), find());
  }
  refresh() {
    return (this.reading ??= this.read().finally(() => (this.reading = null)));
  }
  // The answer for a name. A miss reads the list again first, because the app
  // can be a minute old.
  async look(name) {
    if (this.at === -Infinity) await this.refresh();
    let result = find(this.merge(), name);
    if (!result.app && this.now() - this.at > 5000) {
      await this.refresh();
      result = find(this.list, name);
    }
    return result;
  }
}
module.exports = { InstalledApps, find, core, plain, launcher };
