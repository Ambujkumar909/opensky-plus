// On a real Windows desktop: pauses what plays, and only that, and minimizes the
// window in front. Needs no AI, no microphone and no sound card.
//   npx electron scripts/check-here.js
const { app, BrowserWindow, shell } = require("electron");
const { execFile } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { promisify } = require("node:util");
const { InstalledApps } = require("../app/installed-apps");
const { pauseMedia } = require("../app/media");

// Half a minute of a quiet tone. Windows lists no sound that is over at once.
function tone() {
  const rate = 8000,
    samples = rate * 30;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++)
    wav.writeInt16LE(Math.round(800 * Math.sin(i / 3)), 44 + i * 2);
  return "data:audio/wav;base64," + wav.toString("base64");
}
const wrong = [];
const check = (ok, what) => {
  console.log((ok ? "ok  " : "NOT ") + what);
  if (!ok) wrong.push(what);
};
async function main() {
  const apps = new InstalledApps({});
  const powershell = async (script) => {
    const began = performance.now();
    const answer = await apps.powershell(script);
    const ms = Math.round(performance.now() - began);
    console.log(`Windows said “${answer.stdout.trim()}” after ${ms} ms`);
    return answer;
  };
  check(
    (await pauseMedia(powershell)) === false,
    "nothing plays, so nothing is done",
  );
  const win = new BrowserWindow({
    width: 600,
    height: 400,
    webPreferences: { autoplayPolicy: "no-user-gesture-required" },
  });
  await win.loadURL("data:text/html,<title>Sound</title><audio loop controls>");
  const page = (code) => win.webContents.executeJavaScript(code);
  await page(
    `const sound = document.querySelector("audio"); sound.src = "${tone()}"; sound.play()`,
  );
  await delay(4000);
  check((await page("sound.paused")) === false, "the sound plays");
  check((await pauseMedia(powershell)) === true, "Jarvis paused it");
  check((await page("sound.paused")) === true, "the page says so too");
  check(
    (await pauseMedia(powershell)) === false,
    "asked again, it stays paused",
  );
  check((await page("sound.paused")) === true, "and nothing started it");

  const driver = require("../app/native");
  win.show();
  win.focus();
  await delay(1000);
  const front = driver.active();
  check(win.isFocused(), "the window is in front");
  check(driver.minimize(front), "it has a button to minimize it");
  for (let i = 0; i < 20 && !driver.minimized(front); i++) await delay(50);
  check(driver.minimized(front) && win.isMinimized(), "it is minimized");
  const plain = new BrowserWindow({
    width: 300,
    height: 200,
    minimizable: false,
  });
  const handle = require("koffi").decode(
    plain.getNativeWindowHandle(),
    "void *",
  );
  check(
    !driver.minimize(handle) && !plain.isMinimized(),
    "a window without that button stays",
  );
  plain.destroy();

  await shell.openExternal("ms-settings:bluetooth");
  await delay(5000);
  const { stdout } = await promisify(execFile)("tasklist", [
    "/FI",
    "IMAGENAME eq SystemSettings.exe",
  ]);
  check(/SystemSettings/i.test(stdout), "Windows Settings opened");
}
app.whenReady().then(async () => {
  await main().catch((error) => wrong.push(error.stack));
  for (const what of wrong) console.error(what);
  app.exit(wrong.length ? 1 : 0);
});
app.on("window-all-closed", () => {});
