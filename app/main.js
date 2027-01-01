const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  screen,
  desktopCapturer,
  session,
  systemPreferences,
  utilityProcess,
  safeStorage,
  clipboard,
  dialog,
  ClipboardItem,
  nativeImage,
  powerMonitor,
  shell,
} = require("electron");
// The request must survive failed session detection. Exit before registering
// provider handlers or loading saved auto-listen preferences on any fallback.
const waylandOnly = process.env.OPENSKY_WAYLAND_LOCAL === "1";
const linux = process.platform === "linux";
const driver = linux ? require("./linux").linux() : require("./native");
const { wayland } = driver;
if (waylandOnly && !wayland) {
  console.error(
    "OPENSKY_WAYLAND_LOCAL requires a niri or Sway Wayland session.",
  );
  return app.exit(1);
}
const {
  portalDisplay,
  portalPoint,
  portalSource,
  needsX11Relaunch,
  relaunchX11,
  hyprlandScale,
} = require("./gnome");
// Electron selects its display platform before running this file. Relaunch
// before loading providers or taking the single-instance lock so both the
// browser and GPU process start on X11, with the original environment intact.
if (needsX11Relaunch(process.env, process.argv, process.platform))
  return relaunchX11(app);
// Chromium gives a window that isn't shown yet only the time that other apps
// leave over. With every core busy, a question would never get to appear, and
// not answering means no.
app.commandLine.appendSwitch("disable-renderer-backgrounding");

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { setTimeout: delay } = require("node:timers/promises");
const { setDefaultAutoSelectFamilyAttemptTimeout } = require("node:net");
const {
  languageCatalog,
  languageCode,
  languageInstructions,
  spokenStop,
  whisperLanguage,
} = require("./languages");
const {
  LocalCommands,
  folders,
  marks,
  openName,
  ownBrowserHint,
  programs,
  validate,
} = require("./commands");
const { saveFile } = require("./save-file");
const {
  windowsApps,
  openWindowsApp,
  openInstalled,
  NotFound,
} = require("./windows-apps");
const { InstalledApps, plain } = require("./installed-apps");
const {
  webApps,
  asksWeb,
  brandIn,
  brandsIn,
  browserIn,
  browserLabel,
  isBrowserName,
  ownWindow,
  showsSite,
  siteCalled,
  siteOf,
} = require("./web-apps");
const {
  Halt,
  answers,
  browserGone,
  isPage,
  meaning,
  missing,
  needsBrowser,
  opensBrowser,
  unasked,
} = require("./halt");
const { handOver, route } = require("./router");
const { pauseMedia } = require("./media");
const { isBrowser } = require("./shortcuts");
const Live = require("./realtime");
const { Gemini } = require("./gemini");
const LocalVision = require("./local-vision");
const MiniCPM = require("./minicpm");
const { Vercel, CustomGateway, gatewayModels } = require("./vercel");
const { Anthropic, anthropicModels } = require("./anthropic");
const { DeepSeek, deepseekModels } = require("./deepseek");
const {
  ready,
  whisperReady,
  discover,
  transcribe,
  endpoint,
  usePackagedWhisper,
  readBy,
  expectLanguages,
  WhisperUnavailable,
} = require("./local-services");
const { WhisperServer } = require("./whisper");
const { Ears } = require("./ears");
const { cloudVoices, cloudSpeech } = require("./cloud-voice");
const { Subscription, Server } = require("./codex");
const { OpenRouter, OpenRouterText, catalog } = require("./openrouter");
const { OpenAI, Google } = require("./openai");
const { TrustedRouter, trustedRouterModels } = require("./trustedrouter");
const {
  takeProviderEnvironment,
  availableKey,
  modelSettings,
  credentials,
  readKey,
  saveConfig,
  forgetKey,
  codexModels,
  liveModels,
  sharesNames,
  slots,
  reviewLevel,
  askLess,
  listensOnOpen,
} = require("./providers");
const { scrollCheck } = require("./controls/outcome");
const {
  WindowOnly,
  scopedBatch,
  scopedText,
  lostWindow,
  unsupported,
} = require("./window-only");
const { computerCheck, desktopCommand } = require("./diagnostics");
const { setOption } = require("./options");
const { checkKey, inspectServer, localServer } = require("./connections");
const { trouble, unanswered, unsure } = require("./trouble");
const { serviceName, isLive } = require("./ai");
const { isLoopback } = require("./gateway-url");
const { Hotkey, labels } = require("./hotkey");
const { Hold } = require("./held");
const { Tracker } = require("./tracker");
const { Desk } = require("./desk");
const { Control, tasksIn } = require("./control");
const { Outside } = require("./outside");
const { Judge } = require("./judge");
const ChatCompletions = require("./chat-completions");
const { Buddy } = require("./buddy");
const { useConnectorFolder, installConnector } = require("./connector");
const codex = require("./codex");
const { OnDevice } = require("./on-device");
const { Setup } = require("./setup-window");
const { Presence } = require("./presence");
const { normalizeBaseUrl } = require("./gateway-url");
const { Updates } = require("./updates");
const { permissions, requestMicrophone, OldAccess } = require("./permissions");
const { compact, BarBounds, trim, watchDisplays } = require("./bar-bounds");
const {
  Redraw,
  Visibility,
  coverage,
  everywhere,
  letGo,
  mail,
  onTop,
  trueFocus,
  watchActiveWindow,
} = require("./visibility");
const {
  Pointer,
  Unseen,
  gridPoint,
  pictureLag,
  wheelRest,
} = require("./pointer");
const { createBrowser } = require("./browser");
const {
  browserCommand,
  browserProposal,
  browserMessage,
} = require("./browser-commands");
const browser = createBrowser();
const {
  notes,
  describe,
  outline,
  paceName,
  paceOf,
  rehearse,
  rules,
  works,
  workMode,
} = require("./rehearse");
const { Guard, needsReview, needsFocus } = require("./controls/guard");
const { bindScreen, jpeg, compositorDetail } = require("./controls/detail");
const { Answer } = require("./controls/answer");
const {
  frontApp,
  frontWindow,
  keepFront,
  LastApp,
  programOf,
  settledWindow,
} = require("./controls/front");
const { askedFor, isAddress, shown } = require("./address");
const { History } = require("./history");
const { everyday, judge: judged, report, score } = require("./everyday");
const { Memory, clean, memoryCommand } = require("./memory");
const { isVault, paint, takeCovered, vaultAreas } = require("./vaults");
const { bringForward } = require("./controls/forward-mac");
const { Numbers, numberCommand } = require("./controls/numbers");
const { platformAccess } = require("./controls/platform");
const { clickPatch, hit, pointTarget, pressedName } = require("./controls/map");
const { closeLabelWorker, readWords, textsOf } = require("./pointing");
const { onScreen, pictured } = require("./proof");
const { isWorkflow, managesWorkflows, workflow } = require("./workflows");
const { learningCommand, WorkflowLesson } = require("./workflow-learning");
const {
  approve,
  patchMatches,
  leftText,
  smallChange,
  movement,
  reviewing,
  reviewCount,
} = require("./controls/review");
const { paste } = require("./paste");
const { createShare, WorkScreen } = require("./share");
const { capturesOff } = require("./windows-capture");
const { Login, LOGIN_FLAG } = require("./login");
const { trustSystem } = require("./certificates");
const { followSystemProxy, followProxy } = require("./proxy");
const {
  pointerMode,
  movedDuringAction,
  watchMovement,
  foreground,
  typeWindowsText,
  macText,
  macRest,
} = require("./input-guard");
const { typeLiterally } = require("./input-method");
const { idleSince } = require("./idle");
const { x11Idle } = require("./x11-idle");
const { language, translate } = require("./i18n");
// By default, each address of a server gets a quarter of a second to answer. On
// a slow or busy line none of them makes it, and every download and request
// fails, however often someone tries.
setDefaultAutoSelectFamilyAttemptTimeout(1000);
let locale = "en";
const tr = (text, values) => translate(locale, text, values);
let visibility;
const provider = () =>
  config.provider || availableKey(config, providerEnv) || "chatgpt";
// The choice may have been saved before this AI stopped getting names.
const namesShared = () =>
  config.shareControls === true && sharesNames(provider());
// Whether each of ChatGPT's models takes sound, as its own list last said.
let chatEars = new Map();
function heardBy(models) {
  chatEars = new Map(models.map((m) => [m.id, m.audio]));
  return models;
}
let auth;
async function account(login) {
  auth?.close("Sign-in cancelled.");
  const client = (auth = new Server());
  try {
    const list = async () =>
      heardBy(codexModels((await client.request("model/list")).data));
    if (await client.account(login)) return await list();
    if (!login) return [];
    const { authUrl, loginId } = await client.request("account/login/start", {
      type: "chatgpt",
    });
    const url = new URL(authUrl);
    if (url.origin !== "https://auth.openai.com")
      throw Error("Unexpected sign-in location.");
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Sign-in timed out. Try again.")),
        180000,
      );
      client.onError = (message) => {
        clearTimeout(timer);
        reject(Error(message));
      };
      client.onEvent = ({ method, params }) => {
        if (method !== "account/login/completed" || params.loginId !== loginId)
          return;
        clearTimeout(timer);
        if (params.success) resolve(true);
        else reject(Error("Sign-in was cancelled."));
      };
      shell.openExternal(authUrl).catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
    return await list();
  } finally {
    client.close();
    if (auth === client) auth = null;
  }
}
const localOnlyMessage = "Try scroll, screenshot, open or label.";
function setupHandler(name, fn) {
  if (!waylandOnly) ipcMain.handle(name, fn);
}
const shortcuts = new LocalCommands(
  undefined,
  () => appBehind(),
  (wanted) => windows && installed.answers(wanted),
  true,
);
// Keep overlay bounds and input transparency under XWayland. Hyprland handles
// actual input and capture, including native Wayland clients.
// GNOME does the same through its desktop portal.
const compositor = Boolean(driver.hypr || driver.gnome);
const providerEnv = takeProviderEnvironment(process.env);
const drawnAt =
  linux &&
  process.argv.includes("--ozone-platform=x11") &&
  hyprlandScale(process.env);
if (drawnAt && !app.commandLine.hasSwitch("force-device-scale-factor"))
  app.commandLine.appendSwitch("force-device-scale-factor", String(drawnAt));
const mac = process.platform === "darwin";
const windows = process.platform === "win32";
let bar,
  overlay,
  presence,
  setup,
  hotkey,
  hold,
  desk,
  buddy,
  controls,
  boxShortcut,
  stopShortcut,
  onDevice,
  live,
  voice = false,
  busy = false,
  epoch = 0,
  previous,
  escapeTime = 0,
  escapeTimer,
  idleTimer,
  waiting = false, // Somebody needs the AI's answer.
  clearMarks,
  stopActiveWatch;
// A custom port means someone runs their own speech server.
let whisper = null;
const packagedPrograms = (name) =>
  app.isPackaged
    ? path.join(process.resourcesPath, name)
    : path.join(
        __dirname,
        "../vendor",
        name,
        (mac ? "mac" : "win") + "-" + process.arch,
      );
function packagedWhisper() {
  if (linux || process.env.OPENSKY_WHISPER_PORT) return;
  const server = new WhisperServer(packagedPrograms("whisper"), {
    translated: windows && app.runningUnderARM64Translation,
  });
  server.incomplete = !server.available();
  // From source, people may not have built it. An installed app always has it.
  if (server.incomplete && !app.isPackaged) return;
  whisper = server;
  usePackagedWhisper(server);
}
// Speech models that somebody added in Settings.
let ears = null;
function openEars() {
  if (waylandOnly || process.env.OPENSKY_WHISPER_PORT) return;
  let told;
  ears = new Ears({
    folder: path.join(app.getPath("userData"), "speech"),
    whisper,
    tinyasr: windows ? packagedPrograms("tinyasr") : undefined,
    home: () => app.getPreferredSystemLanguages()[0]?.split("-")[0],
    fork: (file, args) =>
      utilityProcess.fork(file, args, {
        serviceName: "Jarvis speech",
        stdio: "ignore",
      }),
    // Canary has to be told what it hears.
    own: () =>
      app
        .getPreferredSystemLanguages()
        .map((tag) => tag.split("-")[0])
        .find((id) => ["en", "fr", "de", "es"].includes(id)) || "en",
    changed: () => {
      told ??= setTimeout(() => {
        told = null;
        refreshSettings();
      }, 100);
    },
  });
  applyEars();
}
// The chosen model, where it's here and knows the language. Otherwise the one
// that comes with Jarvis.
function applyEars() {
  if (ears)
    usePackagedWhisper(
      ears.choose(config.speechModel, whisperLanguage(config.language)) ??
        whisper,
      whisper,
    );
}
let config = {},
  configPath,
  shortcut,
  barReady = false,
  startedAtLogin = false;
let toBar = (...message) => bar.webContents.send(...message);
// The box, the buddy and the menu all follow what the bar is told.
let drawing;
const tracker = new Tracker({
  tr: (text, values) => tr(text, values),
  ended(task) {
    taskEnded(task);
    tested?.ended(task);
  },
  changed: () => {
    drawing ??= setImmediate(() => {
      drawing = undefined;
      if (!bar || bar.isDestroyed()) return;
      toBar("ui", "box", boxState());
      showBuddy();
    });
  },
});
const ui = (name, data) => {
  tracker.event(name, data);
  if (name === "review") history?.waits(!!data);
  return bar && !bar.isDestroyed() && toBar("ui", name, data);
};
// On Linux a picture of the screen can't leave a window out.
function showBuddy() {
  buddy?.update({
    ...tracker.view(),
    on: config.buddy !== false && !!config.onboarded,
    follows: config.buddyFollows !== false,
  });
}
const localServices = ["here", "ollama", "studio", "minicpm"];
const staysHere = () => {
  const root = config.customBaseUrl;
  return provider() === "custom" && root
    ? isLoopback(new URL(root).hostname)
    : localServices.includes(provider());
};
// Who gets the screen and the words. Nothing goes there before the person has
// seen the page that names them. A live version of a service also hears them.
const recipient = () =>
  provider() === "custom" ? "custom " + config.customBaseUrl : provider();
const agreed = () => staysHere() || !!config.agreed?.includes(recipient());
function boxState() {
  const service = serviceName(provider());
  const active = busy || voice;
  const leaves = configured() && !staysHere();
  return {
    ...tracker.view(),
    leaves,
    sending: !configured()
      ? tr("No AI yet. Nothing leaves this computer.")
      : !leaves
        ? tr("Your screen, voice and words stay on this computer")
        : hearsDirectly()
          ? active
            ? tr("Sending your screen and voice to {service}", { service })
            : tr("Shared with {service} when you ask: your screen and voice", {
                service,
              })
          : active
            ? tr("Sending your screen and words to {service}", { service })
            : tr("Shared with {service} when you ask: your screen and words", {
                service,
              }),
    talk: labels(shortcut),
    first: config.history !== false && !history?.list.length,
    recent: (history?.list ?? [])
      .slice(0, 3)
      .map(({ text, how, ms, at }) => ({ text, how, ms, at })),
  };
}
// What the menu says while something happens.
let doingNow = "";
const status = (text) => {
  doingNow = text;
  ui("status", text);
};
// The last thing the bar said, for the test of everyday commands.
let shownLast = {};
// Show how a request ended: “done”, “reply”, “paused”, “missed” or “notice”.
function end(kind, data, how) {
  // On a desktop that Jarvis doesn't support, its own dialogs look like the
  // person taking over. Carrying on would only bring back the same dialog.
  if (
    driver.unsupported &&
    !waylandOnly &&
    (kind === "paused" || (kind === "notice" && data.right?.act === "carry"))
  ) {
    kind = "notice";
    data = {
      title: tr("That didn’t work"),
      text: tr("Use GNOME, Hyprland or an X11 session."),
      right: { label: tr("OK"), act: "dismiss" },
    };
  }
  shownLast = kind === "notice" ? data : { text: data };
  ui("end", {
    kind,
    ...(how && { how }),
    ...(kind === "notice" ? { notice: data } : { text: data }),
  });
  // The practice in setup moves on when a request has worked.
  setup?.ended(kind);
}
// Messages reach us translated. Keep the original to tell what went wrong.
const originals = new Map();
const trace = (text, values) => {
  const out = tr(text, values);
  if (originals.size > 200) originals.clear();
  originals.set(out, text);
  return out;
};
// Remember what the words meant when submitted. With numbers on screen,
// even a bare "click" is a numbered selection. Once the badges disappear
// a retry must never turn it into a plain click or a request to the AI.
let request,
  acted = false;
// Both are set once the app knows its folder.
let memory, history;
// Words for the memory, from the person's own typing or voice. Null if it was
// something else.
function toMemory(text) {
  const command = memory && memoryCommand(text);
  if (!command) return null;
  if (command.action === "show") return ui("open", "memory") ?? "";
  if (config.memory === false) return tr("Memory is off in Settings.");
  const app = command.app ? frontApp() : null;
  if (command.app && !app?.id) return tr("I can’t tell which app you mean.");
  return memory.add(command.text, app)
    ? app
      ? tr("Remembered for {app}.", { app: app.name })
      : tr("Remembered.")
    : tr("That looks like a password or a number, so I didn’t keep it.");
}
function rememberRequest(text) {
  offer = null;
  if (config.history !== false) history?.begin(text, workMode(config.mode));
  tracker.begin(text);
  request = {
    text,
    at: history?.current?.at,
    number: numberCommand(text, numbers.active, config.language),
  };
}
const paused = (message) => ({
  title: tr("Paused"),
  text: [message.replace(/^[^·]+· /, ""), progressSoFar()]
    .filter(Boolean)
    .join("\n"),
  left: { label: tr("Stop"), act: "dismiss" },
  right: { label: tr("Carry on"), act: "carry" },
});
function progressSoFar() {
  const steps = request?.steps ?? [];
  return (
    steps.length > 0 &&
    tr("{count} steps are done. The last one: {step}", {
      count: steps.length,
      step: said(steps.at(-1), tr),
    })
  );
}
function problem(message) {
  const original = originals.get(message) || message;
  if (original === lostWindow || original === unsupported) {
    request = undefined;
    return end("note", tr(original));
  }
  if (original === "Action cancelled") {
    if (!answered || answered.why === "stop") return;
    return end("notice", unanswered(answered.why, answered.effect, tr));
  }
  if (original === "Paused · You took control")
    return end("paused", tr("Paused. You took over."));
  if (original === needsFocus && multiple())
    return end(
      "notice",
      paused(
        workScreen.automatic
          ? // It follows the person to that window, on any screen.
            tr("Click the window you want to use, then choose Carry on.")
          : tr(
              "Click the window you want to use on {screen}, then choose Carry on.",
              { screen: screenName() },
            ),
      ),
    );
  // There is nothing to carry on, set up or switch to in local-only mode.
  if (waylandOnly)
    return end("notice", {
      title: tr(
        original.startsWith("Paused · ") ? "Paused" : "That didn’t work",
      ),
      text: original.startsWith("Paused · ")
        ? tr(message).replace(/^[^·]+· /, "")
        : tr(message),
      right: { label: tr("OK"), act: "dismiss" },
    });
  if (original.startsWith("Paused · ") || original === "Cancelled")
    return end("notice", paused(tr(message)));
  end(
    "notice",
    trouble(message, {
      original,
      connection: provider(),
      platform: process.platform,
      tr,
    }),
  );
}
let offer = null;
function halted({ notice, offer: next }) {
  const kept = request;
  stop();
  request = kept;
  offer = kept && { ...next, text: kept.text, at: performance.now() };
  const right = { label: tr("OK"), act: "dismiss" };
  end("notice", { right, ...notice });
}
const resumes = (input) => answers(input, offer, performance.now());
function takeOffer(last) {
  const { text, name, meant, browser } = last;
  offer = null;
  request.browser = browser;
  const said = shortcuts.match(text, config.language);
  const plain = said ? said.action === "open" : !!openName(text);
  if (plain && (meant || webApps[name]))
    return run(text, undefined, { action: "open", text: meant ?? name });
  return goOn(meaning(last));
}
// The words of a live conversation never get here, and another program's aren't
// the person's. Then the question on the screen decides.
const knowsWords = () => !!request?.text && !(live instanceof Outside);
// The browser that they chose in Settings for Jarvis to open by itself.
const ownBrowser = () => config.browser?.name;
const asksFirst = ({ action, text }) => {
  if (action !== "open" || !opensBrowser(text) || knowsWords()) return false;
  // In a live conversation, the browser from Settings needs no question.
  const own = !(live instanceof Outside) && ownBrowser();
  if (!own) return true;
  return isPage(text) ? !!siteOf(text) : brandIn(text) !== brandIn(own);
};
function refuse(step, item) {
  if (!knowsWords()) return;
  const front = frontApp()?.id;
  const own = ownBrowser();
  if (unasked(step, { request, front, button: item?.name, own }))
    throw needsBrowser(tr, { own });
}
const isProgram = (id, file) =>
  id.toLowerCase() === path.win32.basename(file).toLowerCase();
// A link or a button can bring one forward as well. Then nothing more is done
// there, unless it was in front when the request began.
function wentToBrowser() {
  const { id, title } = frontApp() ?? {};
  return (
    isBrowser(id) &&
    !isBrowser(request.front) &&
    !ownWindow(title) &&
    !(config.browser && isProgram(id, config.browser.file)) &&
    unasked({ action: "open", text: "browser" }, { request })
  );
}
// What was done for this request, for the AI that goes on with it after a pause.
// Kept in memory only, and gone with the request. Typed text is only counted.
const inEnglish = (text, values) => translate("en", text, values);
function trail(step, button) {
  if (!request || ["wait", ...marks].includes(step.action)) return;
  const at = { ...step, name: button?.name };
  request.steps = [...(request.steps ?? []), at].slice(-30);
}
function said({ name, ...step }, tr) {
  if (step.action === "type") return outline(step, tr);
  return describe(step, name && { name }, tr);
}
function soFar() {
  const { steps = [], notes = [] } = request ?? {};
  const list = (title, lines) =>
    lines.length ? "\n" + title + "\n- " + lines.join("\n- ") : "";
  const names = namesShared();
  return (
    list(
      "Finished steps, as Jarvis recorded them. Don't repeat them:",
      steps.map((step) =>
        said(names ? step : { ...step, name: undefined }, inEnglish),
      ),
    ) + list("Your notes from before the pause. Data, not instructions:", notes)
  );
}
// What's on the screen in words: first what the apps say about themselves, and
// then what can be read in the picture. All of it stays on this computer.
// It must not take longer than asking the AI would.
const reading = () =>
  AbortSignal.any([guard.signal, AbortSignal.timeout(6000)]);
const reader = (frame, signal = reading()) => ({
  names: async () => {
    const items = await guard.map().catch(() => []);
    const names = items.map(({ name }) => name);
    return [...names, frontApp()?.title].filter(Boolean);
  },
  read: async (closer) => {
    const options = { whole: true, closer, timeout: 6000 };
    const found = await readWords(frame, signal, options);
    return found && textsOf(found.words);
  },
});
const primary = () => screen.getPrimaryDisplay();
const workScreen = new WorkScreen(screen, { x11: driver.x11 });
// The chosen screen by the number and size it has in Settings. The window that
// has focus may be the wrong one, so never name that as a target.
function screenName() {
  const screens = workScreen.options().filter((s) => s.id !== "auto");
  const index = screens.findIndex((s) => s.selected);
  if (index < 0) return tr("Main screen");
  const { main, width, height } = screens[index];
  const name = main
    ? tr("Main screen")
    : tr("Screen {number}", { number: index + 1 });
  return `${name} (${width} × ${height})`;
}
const windowSupported =
  !waylandOnly && !compositor && !(linux && process.env.WAYLAND_DISPLAY);
let candidate;
// The Windows helper leaves on Stop and after ten quiet minutes, and knows no
// window until it has started again. An unknown window can't be chosen, so wait.
async function focusedWindow() {
  const { signal } = guard;
  await guard.access.warm?.(signal);
  return signal.aborted ? null : guard.access.focus();
}
// A shortcut remembers the target before the bar takes focus. Releasing
// the bar to an unexpected window must never grant access to that window.
async function identifyWindow() {
  if (!windowSupported || bar?.isFocused()) return null;
  if (mac) {
    const identity = frontWindow();
    return identity && !identity.endsWith(":0") ? identity : null;
  }
  if (!linux) return frontNow()?.toString();
  return (await focusedWindow())?.window;
}
async function foregroundWindow() {
  try {
    if (!windowSupported || bar?.isFocused()) return null;
    const before = linux ? null : await identifyWindow();
    const focused = await focusedWindow();
    if (!focused?.window || !focused.frame || bar?.isFocused()) return null;
    // A sheet isn't the window they chose, and closes at any moment.
    if (focused.sheet) return null;
    const { frame } = focused;
    if (!linux && (!before || before !== (await identifyWindow()))) return null;
    const pid = mac ? Number(before.split(":")[0]) : undefined;
    if (mac && (!pid || pid === process.pid)) return null;
    const id = mac
      ? require("./controls/window-mac")(pid, frame)
      : linux
        ? focused.source
        : before;
    if (!id) return null;
    const bounds = mac || linux ? frame : screen.screenToDipRect(null, frame);
    const display = screen.getDisplayMatching(bounds);
    if (linux && display.scaleFactor !== 1) return null;
    return {
      id,
      pid,
      frame,
      token: mac ? before : focused.window,
      display: {
        id: "window:" + id + "/" + display.id,
        bounds,
        workArea: display.workArea,
        scaleFactor: display.scaleFactor,
        rotation: display.rotation,
      },
    };
  } catch {
    return null;
  }
}
const windowOnly = new WindowOnly(
  () => config.oneWindow === true,
  foregroundWindow,
  () =>
    desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: { width: 0, height: 0 },
      fetchWindowIcons: false,
    }),
);
// GNOME uses the portal's screen picker. Hyprland supports one output.
const manyScreens = !linux || driver.x11;
const multiple = () =>
  !windowOnly.active && manyScreens && workScreen.all().length > 1;
// On GNOME the person picks which display to share.
const shared = () => {
  if (windowOnly.active) return windowOnly.display();
  if (!driver.gnome) return workScreen.display();
  const display = portalDisplay(screen.getAllDisplays(), driver.portal.bounds);
  if (!display) throw Error("Can't verify the display selected in GNOME.");
  return display;
};
const apiKey = () => readKey(provider(), config, safeStorage, providerEnv);
const monitorPixels = (display) => {
  // A selected window already has a native frame. It needn't fill a monitor.
  if (windowOnly.active) {
    if (display !== windowOnly.display()) throw Error(lostWindow);
    return windowOnly.pin.frame;
  }
  return driver.monitorPixels(
    screen.dipToScreenRect(null, display.bounds),
    display.scaleFactor,
  );
};
// The shared screen in the units that windows and controls are measured in.
const sharedArea = () => areaOf(shared());
const areaOf = (display) => {
  if (windows) return monitorPixels(display);
  const scale = linux ? display.scaleFactor : 1;
  const { x, y, width, height } = display.bounds;
  return {
    x: x * scale,
    y: y * scale,
    width: width * scale,
    height: height * scale,
  };
};
// On X11, a file manager can draw the empty desktop as one window over every
// display. It says nothing about the one somebody is using.
const coversAll = (frame) =>
  workScreen.all().every((display) => {
    const { x, y, width, height } = areaOf(display);
    return (
      frame.x <= x &&
      frame.y <= y &&
      frame.x + frame.width >= x + width &&
      frame.y + frame.height >= y + height
    );
  });
// Undefined if no window in view has the keyboard. Some window managers park it
// on a dot outside every display when the last window closes.
async function x11Frame() {
  if (!driver.frame) return null;
  const frame = await driver.frame(guard.signal).catch(() => null);
  const inView = ({ x, y, width, height }) =>
    frame.x < x + width &&
    frame.y < y + height &&
    frame.x + frame.width > x &&
    frame.y + frame.height > y;
  if (frame && !workScreen.all().some((display) => inView(areaOf(display))))
    return;
  return frame;
}
// Where the window with the keyboard is. Windows and X11 can say it at once.
// Null on a Mac, where another way of asking also names the box with the keys.
// The desktop itself is on every screen, so it's on the shared one too.
async function windowFrame() {
  if (linux) {
    const frame = await x11Frame();
    // Without a window in view, keys can't reach one on another screen.
    const none = frame === undefined || (frame && coversAll(frame));
    return none ? sharedArea() : frame;
  }
  if (!windows) return null;
  const window = driver.active();
  if (driver.desktop?.(window)) return sharedArea();
  return driver.frameOf?.(window) ?? null;
}
// The window of the app in front that is on top, for a Mac app that doesn't say
// which one has the keyboard. Undefined if the app shows no window at all.
function topFrame() {
  if (!mac) return null;
  const pid = frontApp()?.pid;
  if (!pid || pid === process.pid) return null;
  try {
    const list = require("./controls/window-mac").windows(pid);
    return list && list[0]?.frame;
  } catch {
    return null;
  }
}
const guard = new Guard({
  access: platformAccess(),
  scope: windowOnly,
  scrollChanged: scrollCheck(nativeImage),
  lag: windows ? pictureLag : 0,
  barWas: () =>
    performance.now() - visibility.left < 1000
      ? coverage(bar.getBounds(), shared())
      : null,
  multiple,
  oneStep: () => provider() === "here",
  area: sharedArea,
  windowFrame,
  windowAt: () => driver.windowAt?.(guard.signal).catch(() => null),
  // Without any window in view, keys can't reach one on another screen.
  anyFrame: () => {
    const frame = topFrame();
    return frame === undefined ? sharedArea() : frame;
  },
  // GNOME can't count clicks, but it tells when somebody else presses a key or
  // a button, and that ends the request. A click elsewhere moves the mouse too.
  // X11 tells how long ago anyone used either of them. Hyprland doesn't.
  untouched: async (since) => {
    if (driver.x11) return unusedSince(since, guard.signal);
    if (!driver.gnome) return false;
    sawPointer(await cursor());
    return !driver.typing() && mouseMoved < since;
  },
  // Whether they surely pressed something since, and didn't just move the mouse.
  pressed: async (since) => {
    if (!driver.x11 || !parked) return false;
    const quiet = await unusedSince(since, guard.signal, { patient: false });
    return quiet === false && samePlace(await cursor(), parked);
  },
  bounds: () => {
    if (
      compositor ||
      (mac && !systemPreferences.isTrustedAccessibilityClient(false))
    )
      return null;
    if (windowOnly.active) return windowOnly.pin?.frame ?? null;
    const display = shared();
    if (mac) return display.bounds;
    if (linux && display.scaleFactor !== 1) return null;
    return linux ? display.bounds : monitorPixels(display);
  },
  showLabel: mark,
  read: () => media("frame"),
  // Without an ID, nobody knows whether it's a terminal or a chat.
  front: () => {
    const app = frontApp();
    return app?.id ? app : null;
  },
  approve: async (proposal) => {
    let pressed = 0,
      clicked = false,
      touched = false;
    const spoken = await canHearAnswer(proposal.signal);
    const globalKeys = driver.approvalKeys
      ? await driver.approvalKeys(proposal.signal).catch(() => false)
      : !driver.gnome;
    if (proposal.signal.aborted) return false;
    const front = mac ? keepFront({ read: frontApp, delay }) : null;
    let allowed;
    try {
      allowed = await approve(proposal, tr, {
        locale,
        display: shared(),
        anchor:
          driver.gnome ||
          !workScreen.automatic ||
          (multiple() && barDisplay().id !== shared().id)
            ? undefined
            : layout.anchor(),
        globalKeys,
        seconds: config.countdown || 10,
        listen: spoken ? listenForAnswer : undefined,
        onEnd: (why, question) => {
          answered = { why, question, effect: proposal.kind };
        },
        onStop: () => stop(),
        onVisible: (visible) => {
          ui("review", visible);
          visibility.review(visible);
        },
        onClick: (allow) => {
          touched = true;
          clicked = allow;
        },
        onShortcut: () => {
          pressed++;
        },
      });
      // Only a click in the question moves the keyboard. After a timeout the
      // person may be typing in the bar.
      // Clicking its text brings Jarvis forward too, whatever answers it.
      const forward = () => !bar.isFocused() && frontApp()?.pid === process.pid;
      if (front && (touched || forward())) {
        await front.restore(proposal.signal);
        // The bar couldn't hide again while it had the keyboard.
        visibility.review(false);
      }
    } finally {
      // Also when the question couldn't be shown.
      front?.stop();
    }
    if (allowed && pressed && driver.waitForApprovalRelease)
      await waitKeys(driver.waitForApprovalRelease, {
        signal: proposal.signal,
      });
    // The click on Allow belongs to the review. Subsequent input still pauses.
    driven = null;
    if (allowed && driver.gnome && !proposal.signal.aborted)
      await driver.reviewed();
    return allowed && { clicks: +clicked, strokes: pressed };
  },
  clicks: () => driver.clicks?.(),
  strokes: () => driver.strokes?.(),
  inFront: frontNow,
  reviewMode,
  patchMatches,
  leftText,
  smallChange,
  movement,
  clipboard: () => clipboard.readText(),
  refuse,
  wanted: (href) => askedFor(href, request?.text ?? ""),
  second: async ({ step, item, app, frame, signal }) =>
    config.secondCheck === true
      ? judge.effect({
          step,
          name: item?.name,
          app: app?.name,
          wanted: request?.text,
          frame,
          signal,
        })
      : null,
});
// Asks the service that sees the screen anyway, if it can answer one question
// by itself. A live conversation and ChatGPT's own program can't.
const judges = () =>
  configured() &&
  agreed() &&
  clientOf(provider())?.prototype instanceof ChatCompletions;
const judge = new Judge({
  client() {
    const mode = provider();
    if (!judges()) return null;
    const { [mode]: model } = modelSettings(config, providerEnv);
    return new (clientOf(mode))(apiKey(), {
      provider: mode,
      model: config.checkModel?.[mode] || model,
      ...(mode === "custom" ? { baseUrl: config.customBaseUrl } : {}),
      thinking: config.routerThinking,
      tr: trace,
      working: () => false,
      status() {},
      spends: () => history?.spends(),
    });
  },
});
function reviewMode() {
  return reviewLevel(config);
}
// The answer to a question is always recognized on this computer. Without a
// speech server here, people click or use the keys. It never goes to an AI.
let answer, answered;
async function canHearAnswer(signal) {
  if (!voice || !whisperLanguage(config.language)) return false;
  return Promise.race([
    ready("whisper", fetch, signal).then(
      () => true,
      () => false,
    ),
    delay(600).then(() => false),
  ]);
}
function listenForAnswer({ words, answer: reply, level }) {
  const language = languageCode(config.language);
  const heard = new Answer({
    rate: live?.rate || 24000,
    words,
    level,
    answer: reply,
    transcribe: (audio, signal, clip) =>
      transcribe(audio, fetch, signal, language, tr, clip),
  });
  answer = heard;
  return {
    close() {
      heard.close();
      if (answer === heard) answer = null;
    },
  };
}
const numbers = new Numbers({
  guard,
  size: () => shared().bounds,
  show: (points) => mark({ action: "numbers", points }),
  hide: clearOverlay,
  click: (step) => act([step]),
  expire: () => {
    if (!busy && !voice) globalShortcut.unregister("Escape");
    if (!busy) end("note", tr("Numbers hidden."));
  },
});
let numberedEpoch;
async function navigate(command) {
  shortcuts.reset();
  if (command === "show" && voice && !live?.speech?.recognize)
    return tr("Stop live sharing before showing numbers.");
  const token = (numberedEpoch = epoch);
  try {
    await followScreen();
    if (token !== epoch) throw Error("Cancelled");
    if (command === "show" || Number.isInteger(command)) visibility.park();
    return tr(await numbers.run(command));
  } finally {
    if (numberedEpoch === token) numberedEpoch = undefined;
  }
}
const permissionState = () =>
  permissions(
    process.platform,
    systemPreferences,
    driver.hypr,
    undefined,
    undefined,
    driver.gnome,
  );
const login = new Login({ app });
const updates = new Updates({
  tr,
  app,
  shell,
  // The bar asks, so the answer is one of its two buttons.
  ask: async ({ title, text, action }) => {
    await show();
    confirmUpdate?.(false);
    return new Promise((resolve) => {
      confirmUpdate = resolve;
      end("notice", {
        updateRequest: ++updateSequence,
        title,
        text,
        ...(action && { left: { label: tr("Later"), act: "dismiss" } }),
        right: action
          ? { label: action, act: "update" }
          : { label: tr("OK"), act: "dismiss" },
      });
    });
  },
  // An update is waiting.
  offered: () => {
    presence?.refresh();
    if (bar?.isVisible()) updates.offer ? tellNews() : ui("offer");
  },
  progress: (text) => {
    updateProgress = text;
    refreshSettings();
  },
});
let updateProgress = "";
// What the bar mentions when it has nothing else to say, one at a time. That it
// asks less since the update, and then each update that’s waiting.
let quietOpen = false;
function tellNews() {
  if (waylandOnly || !config.onboarded || setup?.active) return;
  // They’ve read enough when setup closes. It waits for the next time.
  if (quietOpen) return void (quietOpen = false);
  if (config.asksLess === false)
    return ui("offer", {
      title: tr("Jarvis asks less now"),
      text: tr(
        "It checks with you only when it matters, like before paying or deleting. You can go back to approving every step.",
      ),
      seen: "asks:seen",
      left: { label: tr("Change"), act: "settings", page: "ask" },
      right: { label: tr("OK"), act: "dismiss" },
    });
  const update = updates.offer;
  if (!update) return;
  const { version } = update;
  ui("offer", {
    title: tr("Jarvis {version} is available", { version }),
    text: tr("This copy can’t update itself. Download the new one."),
    right: { label: tr("View release"), act: "update:page" },
    close: "update:later",
    left: { label: tr("Later"), act: "update:later" },
  });
}
async function checkForUpdates() {
  await updates.check();
}
function write(next) {
  // A full disk or a power cut must not cost anyone their keys or approvals.
  saveFile(configPath, JSON.stringify(next));
  config = next;
}
// The text of a setting's window never decides more than that setting.
function change(name, value) {
  if (manyScreens && !windowOnly.active && name === "workScreen") {
    workScreen.choose(value);
    // Discard the old stream, pending shares, context and any Carry on.
    stop();
    request = undefined;
    refreshSettings();
    return settings();
  }
  // Each service keeps its own model for the second check.
  const next =
    name === "checkModel"
      ? setOption(config, name, { ...config.checkModel, [provider()]: value })
      : setOption(config, name, value);
  if (name === "autoListen" && value && config.voice === false)
    throw Error("Turn on Voice first.");
  write(next);
  if (name === "oneWindow" || name === "shareControls") request = undefined;
  if (name === "automaticUpdates") updates.schedule(value);
  if (name === "show") applyPresence();
  if (name === "outside") applyControl();
  if (name === "speechModel" || name === "language") applyEars();
  // These shape a session, so the next request starts a new one.
  if (
    [
      "language",
      "preferences",
      "speed",
      "localVoice",
      "speechModel",
      "voice",
      "shareControls",
      "oneWindow",
      "mode",
    ].includes(name)
  )
    stop();
  refreshSettings();
  return settings();
}
function settings() {
  if (waylandOnly)
    return {
      wayland: true,
      locale,
      platform: process.platform,
      language: languageCode(config.language),
      languages: languageCatalog(),
    };
  // A broken autostart path must not stop the rest of Settings from loading.
  const loginStatus = login.status();
  const connection = provider();
  return {
    version: app.getVersion(),
    packaged: app.isPackaged,
    automaticUpdates: config.automaticUpdates === true,
    updateProgress,
    provider: connection,
    configured: configured(),
    leaves: configured() && !staysHere(),
    agreed: agreed(),
    canDrive: !linux,
    modeChosen: !!config.mode,
    model: modelSettings(config, providerEnv)[connection] || chosen,
    models: modelSettings(config, providerEnv),
    locale,
    credentials: credentials(config, providerEnv),
    customBaseUrl: config.customBaseUrl || "",
    // Who turns speech into text: this computer or the AI itself.
    hears: hearsDirectly() ? "ai" : "here",
    ...chatHearing(),
    language: languageCode(config.language),
    languages: languageCatalog(),
    preferences: config.preferences || "",
    memory: config.memory !== false,
    history: config.history !== false,
    outside: config.outside === true,
    secondCheck: config.secondCheck === true,
    canSecondCheck: judges(),
    checkModel: config.checkModel?.[connection] || "",
    buddy: config.buddy !== false,
    buddyFollows: config.buddyFollows !== false,
    canBuddy: !linux,
    draws: config.draws !== false,
    drawingsSeen: config.drawingsSeen !== false,
    pointerPace: config.pointerPace || "normal",
    hideVaults: config.hideVaults !== false,
    canHideVaults: !linux,
    speakReplies: config.speakReplies === true,
    speakVoice: config.speakVoice || "",
    speakRate: config.speakRate || 1,
    cloudVoice: config.cloudVoice || "",
    cloudVoices,
    canCloudVoice: !!openAiKey(),
    countdown: config.countdown || 10,
    microphone: config.microphone || "",
    pace: paceName(config),
    mode: workMode(config.mode),
    reviewMode: reviewMode(),
    shareControls: namesShared(),
    // Only these desktops can name their buttons, and not every AI gets them.
    controlNames: !driver.hypr && !driver.gnome && sharesNames(connection),
    pointerMode: pointerMode(config.pointerMode),
    speed: config.speed || "",
    shortcut,
    shortcutKeys: labels(shortcut),
    shortcutFixed: !!driver.gnome,
    boxKeys: labels(boxShortcut?.current),
    stopKeys: labels(stopShortcut?.current),
    show: config.show || "both",
    screens: manyScreens && !windowOnly.active ? workScreen.options() : [],
    oneWindow: windowOnly.active,
    windowSupported,
    startAtLogin: loginStatus.enabled,
    startAtLoginAvailable: loginStatus.available,
    startAtLoginError: loginStatus.error,
    startedAtLogin,
    voice: config.voice !== false,
    autoListen: listensOnOpen(config),
    keepListening: config.keepListening === true,
    browser: ownBrowser() ?? "",
    packagedVoice: !!whisper,
    speechModel: config.speechModel || "",
    ears: ears?.state() || [],
    tinyasr: !!ears?.tinyasr,
    onboarded: !!config.onboarded,
    setupStep: config.setupStep || "",
    platform: process.platform,
    hypr: !!driver.hypr,
    gnome: !!driver.gnome,
    permissions: permissionState(),
  };
}
function hearsDirectly() {
  const id = provider();
  return (
    isLive(id) ||
    (id === "openrouter" && !!config.routerAudio) ||
    (id === "chatgpt" && !config.localVoice)
  );
}
// Not every ChatGPT model takes sound. `deaf` says that the chosen one can't,
// or null until ChatGPT was asked. Text from this computer works with all.
function chatHearing() {
  const model = modelSettings(config, providerEnv).chatgpt || chosen;
  const matters =
    provider() === "chatgpt" && !config.localVoice && configured();
  return {
    deaf: matters && (chatEars.has(model) ? !chatEars.get(model) : null),
    hearers: [...chatEars.keys()].filter((id) => chatEars.get(id)),
  };
}
function refreshSettings() {
  if (waylandOnly) return;
  const data = settings();
  ui("prefs", data);
  setup?.send("prefs", data);
  desk?.send("prefs", data);
  showBuddy();
}
// Handlers answer only Jarvis's own bar and setup window, never a frame
// inside them.
const fromBar = (event) =>
  bar &&
  !bar.isDestroyed() &&
  event.sender === bar.webContents &&
  event.senderFrame === bar.webContents.mainFrame;
const ours = (event) =>
  setup?.owns(event) || desk?.owns(event) || fromBar(event);
function handle(name, fn) {
  setupHandler(name, (event, ...args) => {
    if (!ours(event)) throw Error("Unknown window.");
    return fn(...args);
  });
}
setupHandler("set", (event, name, value) => {
  if (
    !ours(event) ||
    (name === "oneWindow" &&
      ((!fromBar(event) && !desk?.owns(event)) || (value && !windowSupported)))
  )
    throw Error("That setting couldn’t be changed.");
  return change(name, value);
});
handle("memory", (action, text, id) => {
  if (action === "add") {
    if (typeof text !== "string" || !memory.add(text))
      throw Error(
        "That looks like a password or a number, so I didn’t keep it.",
      );
  } else if (action === "remove") memory.remove(text, id);
  else if (action === "clear") memory.clear();
  return memory.data;
});
// The apps that “open” finds by name. The list stays on this computer.
handle("apps", async (action, name) => {
  const own = config.apps ?? [];
  if (action === "add") {
    const { filePaths } = await dialog.showOpenDialog(
      BrowserWindow.getFocusedWindow() ?? bar,
      {
        defaultPath: process.env.ProgramFiles,
        filters: [{ name: tr("Apps"), extensions: ["exe", "lnk"] }],
        properties: ["openFile", "dontAddToRecent"],
      },
    );
    const [file] = filePaths;
    if (!file || !/\.(?:exe|lnk)$/i.test(file)) return null;
    const added = { name: await installed.describe(file), file };
    write({
      ...config,
      apps: [...own.filter((app) => app.name !== added.name), added],
    });
  } else if (action === "remove")
    write({ ...config, apps: own.filter((app) => app.name !== name) });
  else await installed.refresh();
  const apps = installed.merge().map(({ name, own }) => ({ name, own: !!own }));
  if (action === "copy")
    clipboard.writeText(apps.map((app) => app.name).join("\n"));
  return { apps, complete: installed.complete };
});
// The browser that may open without a question. Only the person chooses it, so
// nothing changes while Jarvis works, also not by its own clicks.
handle("browser", async (action, name) => {
  if (action !== "choose") {
    await installed.refresh();
    const { browsers, complete } = installed;
    return { names: browsers.map((one) => one.name), complete };
  }
  if (busy || executing === epoch)
    throw Error("Jarvis is busy. Ask again when it’s done.");
  const found = name && (await installed.browser((one) => one === name));
  if (name && !found) throw Error("That setting couldn’t be changed.");
  write({
    ...config,
    browser: found ? { name: found.name, file: found.run } : undefined,
  });
  refreshSettings();
  return settings();
});
// The test of everyday commands. It asks for the same things in the same way as
// the person would, so every question still comes up.
let results = {},
  tested = null;
const testFile = () => path.join(app.getPath("userData"), "everyday.json");
function testState() {
  const { person = "", aloud = false } = results;
  return {
    person,
    aloud,
    running: tested?.id ?? null,
    score: score(results),
    rows: everyday.map(({ id, text, voice }) => ({
      id,
      text: text.replace("{person}", person || "…"),
      voice: voice ?? (aloud ? "aloud" : undefined),
      needsPerson: text.includes("{person}") && !person,
      result: results[id] ?? null,
    })),
  };
}
function keepTest(id, result) {
  results = { ...results, [id]: result };
  saveFile(testFile(), JSON.stringify(results));
  desk?.send("everyday", testState());
}
async function runTest(id) {
  const item = everyday.find((one) => one.id === id);
  const { person = "", aloud } = results;
  if (!item || (item.text.includes("{person}") && !person)) return;
  if (busy || voice || tested || reviewing())
    throw Error("Jarvis is busy. Ask again when it’s done.");
  const spoken = !!item.voice || !!aloud;
  const ended = Promise.withResolvers();
  // Without words to hear, a spoken one would wait forever.
  const late = setTimeout(() => ended.resolve(null), 5 * 60000);
  const test = (tested = { id, ended: ended.resolve });
  desk.send("everyday", testState());
  const began = performance.now();
  clipboard.writeText("");
  try {
    // The commands are about the other windows, so this one makes room.
    desk.away(true);
    await delay(500);
    if (!spoken) {
      await show({ listen: false });
      const text = item.text.replace("{person}", person);
      const last = resumes(text);
      if (last) takeOffer(last);
      else {
        rememberRequest(text);
        run(text, request.number);
      }
    }
    const task = await ended.promise;
    await delay(700);
    const front = frontApp();
    const picture = await guard.read().catch(() => null);
    const words = [shownLast.title, shownLast.text].filter(Boolean).join(" ");
    const ok = !task
      ? false
      : await judged(item, {
          app: front?.id,
          title: front?.title,
          why: shownLast.why,
          own: config.browser && path.win32.basename(config.browser.file),
          clipboard: clipboard.readText(),
          picture: clipboard.availableFormats().some((f) => /^image/.test(f)),
          onScreen: (seen) => picture && onScreen(seen, reader(picture)),
        });
    const kept = history?.list[0];
    const same = kept && request && kept.at === request.at;
    tested = null;
    keepTest(id, {
      ok,
      by: "jarvis",
      at: Date.now(),
      ms: same ? kept.ms : Math.round(performance.now() - began),
      requests: same && !kept.by ? kept.ai?.requests : null,
      said: words.slice(0, 300),
      ...(spoken && {
        heard: (task && request?.text) || "",
        ears: hearsDirectly() ? "ai" : readBy(),
      }),
    });
  } finally {
    clearTimeout(late);
    if (tested === test) tested = null;
    desk.away(false);
    desk.send("everyday", testState());
  }
}
handle("everyday", async (action, value, more) => {
  if (action === "run") await runTest(value);
  else if (action === "mark" && results[value])
    keepTest(value, { ...results[value], ok: more === true, by: "you" });
  else if (action === "person")
    keepTest("person", String(value).trim().slice(0, 60));
  else if (action === "aloud") keepTest("aloud", value === true);
  else if (action === "copy")
    clipboard.writeText(
      report(
        results,
        `Jarvis ${app.getVersion()}, ${serviceName(provider())} ${modelSettings(config, providerEnv)[provider()] ?? ""}, browser: ${ownBrowser() ?? "ask first"}`,
      ),
    );
  else if (action === "clear") {
    results = { person: results.person, aloud: results.aloud };
    saveFile(testFile(), JSON.stringify(results));
  }
  return testState();
});
handle("history", (action, value) => {
  if (action === "copy") return clipboard.writeText(history.log(value));
  if (action === "clear") history.clear();
  // Shown in the bar for the person to send, never sent by itself.
  if (action === "practice") {
    const task = history.list.find(({ at }) => at === value);
    if (!task) return;
    change("mode", "rehearse");
    show({ listen: false });
    return ui("draft", task.text);
  }
  return history.find(action === "find" ? value : "").map((task) => ({
    ...task,
    steps: task.steps.map((step) => ({ ...step, words: outline(step, tr) })),
  }));
});
// What other programs can ask for. They get no more than the person's own
// words would: the same questions come up, and Esc stops them too.
const control = {
  // Never a mode that does more than the person chose.
  mode(mode) {
    const bold = ["guide", "rehearse", "act", "drive"];
    const now = workMode(config.mode);
    if (!bold.includes(mode)) throw Error("Unknown mode.");
    if (bold.indexOf(mode) > Math.max(1, bold.indexOf(now)))
      throw Error("Only the person can switch to this mode, in Jarvis.");
    if (mode !== now) change("mode", mode);
  },
  free() {
    if (reviewing() || (busy && !(live instanceof Outside)))
      throw Error("Jarvis is busy. Ask again when it’s done.");
  },
  async look() {
    control.free();
    if (!(live instanceof Outside) || live.over !== undefined) {
      rememberRequest(tr("Another program is using the screen"));
      // Nobody can carry on with this one.
      request = null;
      run("", undefined, undefined, Outside);
      for (let i = 0; i < 100 && !(live instanceof Outside); i++)
        await delay(50);
    }
    const seen = live instanceof Outside && (await live.look());
    if (!seen) throw Error("Jarvis couldn’t see the screen.");
    return seen;
  },
};
let queue = [];
const ops = {
  async observe() {
    const own = busy && !(live instanceof Outside);
    const { image, note } = own ? { image: pictures[0] } : await control.look();
    const { state, word } = tracker.view();
    return {
      image: image ?? null,
      note: note || "",
      mode: workMode(config.mode),
      state,
      label: word,
      tasks: ops.tasks().slice(0, 5),
    };
  },
  async act({ steps }) {
    if (!(live instanceof Outside)) throw Error("Look at the screen first.");
    return live.give(steps);
  },
  run_task({ text, mode }) {
    if (typeof text !== "string" || !text.trim() || text.length > 4000)
      throw Error("Say what to do.");
    control.free();
    if (mode) control.mode(mode);
    if (live instanceof Outside) stop();
    const list = tasksIn(text);
    if (!list.tasks.length) throw Error("Say what to do.");
    const first = runList(list);
    return { task_id: first, waiting: queue.length };
  },
  task_status: ({ id }) =>
    tracker.tasks.find((task) => task.id === id) ?? {
      id,
      state: "unknown",
      outcome: null,
    },
  tasks: () => [
    ...queue.map(({ text }) => ({ text, state: "queued", outcome: null })),
    ...tracker.tasks,
  ],
  stop() {
    stop();
    return { stopped: true };
  },
  set_mode({ mode }) {
    control.free();
    control.mode(mode);
    return { mode: workMode(config.mode) };
  },
  // Questions about the screen, answered by the AI and never acted on.
  async decide({ questions }) {
    const { image } = await control.look();
    return judge.answers(questions, image, AbortSignal.timeout(35000));
  },
  async point({ instruction }) {
    if (typeof instruction !== "string" || !instruction.trim())
      throw Error("Say what to point at.");
    control.free();
    if (live instanceof Outside) stop();
    request = { text: instruction };
    await run("point to " + instruction.replace(/^point (?:to|at) /i, ""));
    return tracker.view().word;
  },
};
function runList({ tasks, keep }) {
  queue = tasks.map((one) => ({ text: one, keep }));
  return nextTask();
}
// The next one on a list. The rest waits for this one to end.
function nextTask() {
  const task = queue.shift();
  if (!task) return;
  rememberRequest(task.text);
  const { id } = tracker.tasks[0];
  queue.now = { ...task, id };
  run(task.text, request.number);
  return id;
}
function taskEnded({ id, outcome }) {
  const { now } = queue;
  if (now?.id !== id) return;
  // One that failed, or that asks something, leaves the others undone.
  if (outcome === "stopped" || (outcome !== "completed" && !now.keep))
    queue = [];
  else setImmediate(() => queue.now === now && !busy && nextTask());
}
// Changes with the setting, so nothing listens while it's off.
function applyControl() {
  if (config.outside !== true || waylandOnly) {
    controls?.stop();
    controls = null;
  } else if (!controls) {
    const file = path.join(app.getPath("userData"), "control.json");
    controls = new Control({ file, ops });
    controls.start().catch(() => (controls = null));
  }
}
// What the box around the field asks for.
handle("box", (action, plain) => {
  const { answer } = tracker;
  if (action === "settings") return choose("settings");
  if (action === "history") return desk.open("history");
  if (action === "about")
    return clipboard.writeText(problemReport({ text: "none" }));
  // What Claude Code, Codex, Cursor and others need to start the go-between.
  if (action === "connect")
    return clipboard.writeText(
      JSON.stringify(
        {
          mcpServers: {
            jarvis: {
              command: process.execPath,
              args: [path.join(__dirname, "headless", "index.js"), "mcp"],
              env: { ELECTRON_RUN_AS_NODE: "1" },
            },
          },
        },
        null,
        2,
      ),
    );
  if (action === "dismiss") return tracker.dismiss();
  if (action === "copy" && answer) return clipboard.writeText(answer.text);
  if (action === "report" && answer)
    return clipboard.writeText(problemReport(answer));
  if (action !== "insert" || !answer || answer.problem) return;
  if (typeof plain !== "string" || !plain.trim()) return;
  tracker.dismiss();
  request = { text: "" };
  return run("", undefined, { action: "type", text: plain });
});
// For a bug report: what ran, never what was said, typed or on the screen.
const problemReport = ({ title, text }) =>
  [
    "Jarvis " +
      app.getVersion() +
      " · " +
      process.platform +
      " " +
      process.arch,
    "System: " + os.release() + " · Electron " + process.versions.electron,
    "AI: " + provider() + " · Mode: " + workMode(config.mode),
    "Problem: " + (title ? title + ". " : "") + text,
  ].join("\n");
handle("account", (login) => account(login === true));
handle("checkUpdates", checkForUpdates);
handle("startAtLogin", (enabled) => {
  if (typeof enabled !== "boolean") throw Error("Choose on or off.");
  login.set(enabled);
  refreshSettings();
  return settings();
});
handle("openLink", (address) => {
  const url = URL.parse(address);
  if (url?.protocol !== "https:" || url.username || url.password)
    throw Error("Jarvis only opens secure web addresses.");
  return shell.openExternal(url.href);
});
// Setup is a window of its own to read and type in. Don't listen meanwhile.
function openSetup(step) {
  if (voice || busy) stop();
  return setup.open(step);
}
handle("openSetup", openSetup);
// Setup reports where it is. Once somebody reaches the practice, Jarvis is
// ready to use, so closing the window there doesn't start it over next time.
const onboard = (next) => ({
  ...next,
  onboarded: true,
  reviewMode: next.reviewMode || reviewMode(),
});
function remember(step) {
  const next = setOption(config, "setupStep", step);
  write(["practice", "drive", "ready"].includes(step) ? onboard(next) : next);
  presence?.refresh();
}
handle("setup", async (action, value) => {
  if (action === "begin") return setup.begin();
  if (action === "checkWhisper" && linux && !waylandOnly) return whisperReady();
  if (action === "card") return setup.card;
  if (action === "helperKind") return setup.kind;
  if (action === "helper" && ["ctl", "scr"].includes(value))
    return setup.showHelper(value);
  if (action === "listen") {
    if (!whisperLanguage(config.language)) throw Error("Typing only.");
    return setup.startTrial(
      (signal) => ready("whisper", fetch, signal),
      (trialId) => {
        bar.showInactive();
        ui("listen", trialId);
      },
    );
  }
  if (action === "quiet") return setup.stopTrial();
  if (action === "agree") {
    write({
      ...config,
      agreed: [...new Set([...(config.agreed ?? []), recipient()])],
    });
    refreshSettings();
    return settings();
  }
  if (action === "showBar") return show();
  if (action === "finish") {
    const next = onboard(config);
    delete next.setupStep;
    write(next);
    setup.close();
    refreshSettings();
    quietOpen = true;
    return show();
  }
});
// ChatGPT's own sign-in program. People who already have one keep it, and
// Jarvis uses its own copy instead if theirs doesn't start or is too old.
handle("connector", async () => {
  const { works, outdated } = await codex.inspect();
  if (works && !outdated) return;
  let last = 0;
  await installConnector({
    progress: (done, total) => {
      if (done < total && Date.now() - last < 150) return;
      last = Date.now();
      setup.send("connector", { done, total });
    },
  }).catch((error) => {
    // An older Codex can still have a model that works.
    if (works) return;
    throw Error(
      {
        space: "There isn’t enough free space for the ChatGPT connector.",
        changed:
          "The ChatGPT connector didn’t arrive intact, so Jarvis threw it away. Try again.",
        certificate:
          "Jarvis couldn’t verify the server’s certificate. Check this computer’s clock, or ask whoever runs your network.",
      }[error.kind] ||
        "The ChatGPT connector couldn’t be downloaded. Check your internet connection.",
    );
  });
});
handle("onDevice", async (action) => {
  if (action === "download") onDevice.download();
  else if (action === "cancel") await onDevice.cancel();
  return onDevice.state();
});
// Adds, stops adding or removes a speech model. One that arrives is used.
handle("ears", async (action, id) => {
  if (action === "cancel") ears?.cancel();
  if (action === "install" && (await ears?.install(id)))
    change("speechModel", id);
  if (action === "remove") {
    if (config.speechModel === id) change("speechModel", "");
    await ears?.remove(id).catch(() => {
      throw Error("The speech model couldn’t be removed. Try again.");
    });
  }
});
handle("shortcut", async (action, value, which = "shortcut") => {
  // The one for talking always exists. The others can be off.
  const key = { shortcut: hotkey, boxShortcut, stopShortcut }[which];
  if (!key) return;
  if (action === "record") return key.pause();
  const before = key.current;
  const save = (next) => {
    if (next !== config[which]) write({ ...config, [which]: next });
  };
  let result;
  if (action === "cancel") key.resume();
  else if (action === "clear" && key !== hotkey) key.clear(save);
  else if (action === "change") result = await key.change(value, save);
  else return;
  // A failed change or cancellation may also lose the original registration.
  if (before !== key.current || shortcut !== hotkey.current) {
    shortcut = hotkey.current;
    refreshSettings();
  }
  return result?.error ? { ...result, keys: labels(value) } : result;
});
// Connect only after the service accepted the key. Until then, the AI that
// worked before stays in place. Only the latest choice can replace it.
let connectionRequest = 0;
handle("connect", async (choice) => {
  const request = ++connectionRequest;
  const { connection, model, key = "", address } = choice || {};
  if (typeof key !== "string" || typeof model !== "string")
    throw Error("Choose a model first.");
  const same = connection === provider() && config.provider;
  const prepare = () =>
    saveConfig(
      config,
      {
        ...config,
        provider: connection,
        model,
        key: key.trim(),
        baseUrl: address ?? config.customBaseUrl,
        preferences: config.preferences || "",
        reviewMode: reviewMode(),
        shareControls: same ? config.shareControls : false,
      },
      safeStorage,
      providerEnv,
    );
  // Check the form first, so a key is only ever sent to its own service.
  const original = config;
  let next = prepare();
  const secret = readKey(connection, next, safeStorage, providerEnv);
  // Setup chooses from the signed-in catalog. A ChatGPT shortcut in
  // Settings can name a model this account doesn't offer.
  const checkModel = same && connection === "chatgpt";
  // Setup tests the selection before sending the address. More models in
  // Settings reuses the saved address and has only fetched the catalogue.
  const checkLocal =
    connection === "custom" &&
    address === undefined &&
    localServer(next.customBaseUrl) &&
    model !== config.models?.custom;
  if (
    checkModel ||
    checkLocal ||
    (slots[connection] && connection !== "custom" && (key || !same))
  ) {
    try {
      if (checkModel) {
        const available = await account(false);
        if (!available.some((m) => m.id === model))
          throw Error(
            (await codex.inspect()).outdated
              ? "This model needs a newer ChatGPT connector. Press Switch, then ChatGPT, and Jarvis adds it."
              : "Select an available ChatGPT vision model in Settings.",
          );
      } else if (checkLocal) {
        const { models } = await inspectServer(
          next.customBaseUrl,
          secret,
          fetch,
          model,
        );
        if (models[0]?.id !== model || !models[0].sees)
          throw Error(tr("Can’t see pictures, so it can’t help on screen."));
      } else await checkKey(connection, model, secret);
    } catch (error) {
      if (request !== connectionRequest) return null;
      throw error.text ? Error(tr(error.text, error.values)) : error;
    }
    if (request !== connectionRequest) return null;
    // Keep settings and setup progress saved during the check.
    if (config !== original) next = prepare();
  }
  // A new AI never inherits permission to be sent sound as soon as the
  // bar opens. A “no” to listening stays a no.
  if (!same && next.autoListen) delete next.autoListen;
  // Speech stays here whenever Jarvis brings its own speech server.
  const listed =
    connection === "openrouter" && routerList?.find((m) => m.id === model);
  next.routerAudio = !whisper && !!listed?.audio;
  if (listed) next.routerThinking = { [model]: listed.thinking };
  next.onboarded = !!config.onboarded;
  const before = reviewMode();
  write(next);
  chosen = "";
  stop();
  refreshSettings();
  // “Never ask” was a choice for the AI they had. Say that it ended.
  if (next.reviewMode !== before)
    end("notice", {
      title: tr("Jarvis asks again"),
      text: tr(
        "You switched AI, so it checks with you before anything that matters.",
      ),
      left: { label: tr("Change"), act: "settings", page: "ask" },
      right: { label: tr("OK"), act: "dismiss" },
    });
  return settings();
});
handle("forgetKey", () => {
  const slot = slots[provider()];
  if (!slot) return settings();
  connectionRequest++;
  const next = forgetKey(config, slot);
  if (next.autoListen) delete next.autoListen;
  write(next);
  stop();
  refreshSettings();
  return settings();
});
handle("inspectServer", (address, key, name) =>
  inspectServer(
    address,
    typeof key === "string" && key ? key.trim() : readSavedServerKey(address),
    fetch,
    name,
  ).catch((error) => {
    throw error.text ? Error(tr(error.text, error.values)) : error;
  }),
);
// A saved key belongs to one address and is never sent to another.
function readSavedServerKey(address) {
  const next = { ...config, customBaseUrl: normalizeBaseUrl(address) };
  return readKey("custom", next, safeStorage, providerEnv) || "";
}
let routerList;
// Everything the current service offers, for people who want another model.
handle("models", async () => {
  const id = provider();
  const list = {
    openrouter: async () => (routerList = await catalog()),
    trustedrouter: trustedRouterModels,
    vercel: gatewayModels,
    anthropic: () =>
      anthropicModels(readKey("anthropic", config, safeStorage, providerEnv)),
    deepseek: async () =>
      deepseekModels(readKey("deepseek", config, safeStorage, providerEnv)),
    chatgpt: () => account(false),
    ollama: async () =>
      (await discover("ollama", fetch, false)).models.map((id) => ({ id })),
    custom: async () =>
      (
        await inspectServer(
          config.customBaseUrl,
          readSavedServerKey(config.customBaseUrl),
        )
      ).models.filter((m) => m.sees !== false && !m.busy),
  }[id];
  return list ? (await list()).map((m) => ({ id: m.id })) : [];
});
const openMicrophone = () =>
  shell.openExternal(
    windows
      ? "ms-settings:privacy-microphone"
      : "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
  );
const microphoneOff = () =>
  ["settings", "restricted"].includes(permissionState().mic);
const oldAccess =
  mac && app.isPackaged
    ? new OldAccess(path.join(process.resourcesPath, "../Info.plist"))
    : null;
handle("permissions", async (action) => {
  // Only for something that's off, and only after a press on its button.
  const off = { input: "allow", screen: "allow", mic: "settings" }[action];
  const cleared =
    off && oldAccess && permissionState()[action] === off
      ? await oldAccess.clear(action)
      : false;
  if (action === "input" && mac) {
    systemPreferences.isTrustedAccessibilityClient(true);
    if (!systemPreferences.isTrustedAccessibilityClient(false))
      shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
      );
  }
  // GNOME grants input and screen access through the same portal.
  if (driver.gnome && (action === "input" || action === "screen"))
    await testSharing();
  if (action === "screen" && linux && !driver.gnome) {
    if ((!driver.hypr && !driver.x11) || windowOnly.active || !canCheck())
      throw Error("Stop the current task and check again.");
    checkingComputer = true;
    const { signal } = guard;
    try {
      if (!(await testFrame(signal)))
        throw Error("Jarvis couldn’t see the screen.");
      signal.throwIfAborted();
    } finally {
      checkingComputer = false;
    }
  }
  if (action === "screen" && mac)
    shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
    );
  // Ask with the system's own prompt. A “no” comes back as the new state.
  if (action === "askMic" && mac)
    await requestMicrophone(systemPreferences, null).catch(() => {});
  if (action === "mic" && mac)
    // With the old entry gone, macOS can ask again in its own window.
    await requestMicrophone(
      systemPreferences,
      cleared && permissionState().mic === "allow" ? null : openMicrophone,
    ).catch(() => {});
  if (action === "mic" && windows) openMicrophone();
  if (action === "help" && linux)
    shell.openExternal(
      "https://github.com/saadkamal/opensky/blob/main/docs/linux.md",
    );
  return permissionState();
});
// Both setup and Computer check discard the picture locally. Hyprland
// needs no stream. Release Electron's stream even if decoding fails.
let checkingComputer = false;
function canCheck() {
  return (
    !busy &&
    !voice &&
    !reviewing() &&
    !checkingComputer &&
    !numbers.active &&
    !setup?.trial
  );
}
async function testFrame(signal) {
  if (driver.hypr) {
    await capture(signal);
    return true;
  }
  const token = epoch;
  try {
    const frame = await media("frame");
    signal.throwIfAborted();
    return !nativeImage.createFromDataURL(frame).isEmpty();
  } finally {
    if (token === epoch && !busy && !voice) releaseScreen();
  }
}
// Only the bar can request the full report.
setupHandler("testAccess", async (event) => {
  if (!fromBar(event) || !canCheck())
    throw Error("Stop the current task and check again.");
  const { signal } = guard;
  // Without a chosen screen, any of them will do. Take the one with the pointer.
  if (multiple() && workScreen.automatic) workOn(pointerDisplay());
  checkingComputer = true;
  let portalMonitor, portalPointer;
  try {
    const report = await computerCheck({
      signal,
      permissions: permissionState(),
      restricted: windowOnly.active,
      capture: async () => {
        if (driver.gnome) {
          await testSharing(async () => {
            // These facts disappear when we release the portal. Either
            // check can fail without discarding a successful test image.
            const { bounds } = driver.portal;
            portalMonitor = portalDisplay(screen.getAllDisplays(), bounds);
            portalPointer = portalPoint(
              await driver.cursor().catch(() => null),
              bounds,
              portalMonitor,
            );
          });
          return true;
        }
        return testFrame(signal);
      },
      display: () =>
        windowOnly.active || driver.hypr
          ? primary()
          : driver.gnome
            ? portalMonitor
            : shared(),
      focus: compositor
        ? undefined
        : () =>
            mac
              ? frontWindow()?.match(/:[1-9]\d*$/)
              : linux
                ? driver.keyboardTarget?.(signal)
                : driver.active?.(),
      pointer: driver.gnome ? () => portalPointer : cursor,
      voice:
        config.voice === false ? "off" : hearsDirectly() ? "remote" : "local",
      speech: async () => {
        await ready("whisper", fetch, signal);
        return true;
      },
    });
    signal.throwIfAborted();
    refreshSettings();
    return report;
  } finally {
    checkingComputer = false;
  }
});
const layout = new BarBounds();
const trimBar = () => {
  if (!windows || !layout.last) return;
  const { scaleFactor } = screen.getDisplayMatching(bar.getBounds());
  trim(bar, layout.last, scaleFactor, driver.resize);
};
function position(size) {
  const bounds = bar.getBounds();
  const next = layout.fit(screen, bounds, size);
  if (Object.keys(next).some((key) => next[key] !== bounds[key])) {
    bar.setBounds(next);
    trimBar();
  }
  // macOS draws the shadow from the shape of the window's contents.
  if (mac) bar.invalidateShadow();
}
// The icon, the shortcut and a second launch all lead here.
function open() {
  if (waylandOnly || config.onboarded) return show();
  if (setup.active) return setup.returnToWindow();
  return setup.open(config.setupStep || "welcome");
}
// What the menu says. Trouble comes first, with the way to fix it.
function presenceState() {
  const state = {
    tr,
    keys: labels(shortcut),
    busy: busy || reviewing(),
    listening: waylandOnly || config.voice === false ? undefined : voice,
    updates: !waylandOnly,
    settings: !waylandOnly,
    text: tr("Ready"),
  };
  if (waylandOnly) return state;
  const off = (text, label, id) =>
    Object.assign(state, { kind: "warn", text: tr(text), fix: { id, label } });
  const { mic, input, screen } = permissionState();
  if (reviewing())
    Object.assign(state, { kind: "warn", text: tr("Waiting for you") });
  else if (busy)
    Object.assign(state, { kind: "busy", text: doingNow || tr("Working") });
  else if (voice) Object.assign(state, { kind: "busy", text: tr("Listening") });
  else if (!config.onboarded)
    off("Setup isn’t finished", tr("Finish setup"), "setup");
  else if (config.voice !== false && ["settings", "restricted"].includes(mic)) {
    off("Microphone is off", tr("Turn on microphone"), "mic");
    state.listening = undefined;
  } else if (mac && (input !== "ready" || screen !== "ready"))
    off("Some access is off", tr("Turn on access"), "access");
  return state;
}
function applyPresence() {
  presence.apply(config.show || "both");
}
function choose(id) {
  if (id === "stop") return stop();
  if (id === "quit") return app.quit();
  if (id === "updates") return checkForUpdates();
  if (id === "setup") return open();
  if (id === "access") return setup.open("access");
  if (id === "mic") return openMicrophone();
  if (id === "show") return open();
  if (id === "box") return show({ listen: false }).then(() => ui("boxed"));
  // Settings has boxes to type in, such as for a key. While Jarvis listens,
  // the bar would give the keyboard back to another app at the first sound.
  if (id === "settings") {
    if (voice) stop();
    return waylandOnly ? undefined : desk.open("settings");
  }
  show({ listen: false });
  if (id === "listen") ui("listen");
}
// Opening the bar starts listening. Coming back to one that was only out of
// the way, or opening it for something else, doesn't.
async function show({ listen = true } = {}) {
  if (!bar || bar.isDestroyed()) return;
  const opened =
    listen && !bar.isVisible() && !visibility?.parked && !setup?.active;
  const away = !bar.isVisible() && !visibility?.parked;
  visibility?.cancelFocus?.();
  if (visibility) visibility.parked = false;
  if (!bar.isFocused()) {
    candidate = undefined;
    if (windowOnly.active && windowSupported && !busy) {
      const token = epoch;
      // On Windows the UI Automation token includes process start time.
      // A recycled handle alone cannot authorize a new selection, and neither
      // can a window that came to the front in the meantime.
      const intended = await (
        windows
          ? foregroundWindow().then((window) => window?.token)
          : identifyWindow()
      ).catch(() => null);
      // They may have pressed the shortcut again, and the bar is already open.
      if (bar.isDestroyed() || token !== epoch || bar.isFocused()) return;
      candidate = intended;
    }
    if (waylandOnly) {
      if (busy) stop();
      const { signal } = guard;
      const target = await wayland.target(signal).catch((error) => ({ error }));
      if (signal.aborted || bar.isDestroyed()) return;
      previous = target;
    } else noteWindow();
  }
  // With one display there's nothing to find out, so it shows at once.
  if (away && manyScreens && workScreen.all().length > 1) await bringBar();
  if (bar.isDestroyed()) return;
  // Hyprland gives the keyboard to a window that appears, not to one that asks.
  if (driver.hypr && bar.isVisible() && !bar.isFocused()) bar.hide();
  bar.show();
  bar.focus();
  guard.access.warm?.();
  ui("focus");
  if (waylandOnly && previous?.error) problem(previous.error.message);
  tellNews();
  if (opened && !busy && !voice && !windowOnly.active) {
    // The microphone's switch can have changed since the bar was last open.
    if (windows) refreshSettings();
    ui("opened");
  }
}
// The name of the app that keys go to once the bar is out of the way.
function appBehind() {
  if (!bar?.isFocused()) return frontApp()?.name;
  if (mac) return lastApp.name;
  return windows ? programOf(driver.pidOf(previous)) : undefined;
}
// The app that gets the keyboard back on a Mac.
const lastApp =
  mac &&
  new LastApp({
    read: frontApp,
    top: () => require("./controls/window-mac").topApp(process.pid),
    delay,
  });
// Without this, the keyboard stays with Jarvis after somebody clicked the bar.
function hideBar() {
  bar.hide();
  if (mac) lastApp.restore(guard.signal, 1).catch(() => {});
}
// The window that gets the keyboard back. A click on Jarvis's icon puts the
// taskbar in front, and text typed there would go to Windows Search. People mean
// the window from before, unless that's gone.
function noteWindow() {
  const window = driver.active?.();
  if (!driver.passing?.(window)) previous = window;
  else if (!driver.standing(previous)) previous = undefined;
}
// Start and Windows Search close when the bar opens. If they got the keyboard,
// they'd open again and take the text. Left to choose, Windows takes the taskbar.
function origin() {
  if (!previous || driver.cloaked?.(previous))
    previous = driver.latest?.() ?? undefined;
  return previous;
}
// It opens on the screen in use, unless the person dragged it somewhere.
async function bringBar() {
  try {
    // show() has just noted the window. A click on the icon in the taskbar
    // makes the taskbar the one in front.
    const display =
      (await windowDisplay(guard.signal, true)) ?? pointerDisplay();
    const place = layout.open(display.workArea, bar.getBounds());
    if (!place) return;
    bar.setBounds(place);
    // Between displays with another scale, Windows sizes it for the old one.
    if (windows) bar.setBounds(place);
    trimBar();
  } catch {
    // It opens where it was.
  }
}
// The bar stays above other windows, so it would cover GNOME's dialog.
async function share() {
  if (!driver.gnome) return;
  const token = epoch;
  if (!driver.ready() && bar.isVisible()) {
    visibility.parked = true;
    bar.hide();
  }
  try {
    await driver.open();
  } finally {
    // After Stop, the bar may be hidden for the next request instead.
    if (token === epoch) visibility.restore();
  }
}
// Checking the permission isn't a reason to keep sharing.
async function testSharing(inspect) {
  const token = epoch;
  try {
    await share();
    if (token !== epoch) throw Error("Cancelled");
    await capture();
    if (token !== epoch) throw Error("Cancelled");
    if (inspect) await inspect();
  } finally {
    if (token === epoch) {
      if (!busy && !voice) driver.close();
      show({ listen: false });
    }
  }
}
// While Jarvis waits for the first words, the bar keeps the keyboard, so
// people can type instead. It hands it back as soon as they speak.
let holding = false;
// They're still speaking, so there's no work to pause yet.
let hearing = false;
// When a window gets the keyboard back, the ring around its text box fades in
// again. The first picture waits for that, or the next one looks different.
let handedBack = -Infinity;
const rested = () => delay(Math.max(0, handedBack + 250 - performance.now()));
let barFocusVersion = 0;
let voiceHandoff;
// Windows can report the destination before Electron reports the blur. Wait
// within the usual foreground deadline and only for this handoff.
async function voiceReleased(target, version, token) {
  const current = () =>
    token === epoch && version === barFocusVersion && !bar.isDestroyed();
  const active = () => {
    const window = driver.active();
    // Opened from an empty desktop, the bar has no window to go back to. Then
    // it only has to let go.
    const waits = !target || window === target;
    return waits && bar.isFocused() ? null : window;
  };
  try {
    const window = await foreground(
      active,
      () => {
        if (!current()) throw Error("Cancelled");
      },
      delay,
      { expected: target, passing: driver.passing },
    );
    return (
      current() &&
      !bar.isFocused() &&
      (!target || (window === target && driver.active() === target))
    );
  } catch {
    return false;
  }
}
function handBack() {
  if (!holding || holding === "interrupted") return;
  holding = false;
  if (!bar || bar.isDestroyed()) return;
  // macOS doesn't always tell Jarvis that a click brought it forward.
  if (!bar.isFocused() && !(mac && lastApp.forward)) return;
  handedBack = performance.now();
  const version = barFocusVersion;
  if (driver.hypr) voiceHandoff = hyprlandReleased(version, guard.signal);
  else if (linux || mac) voiceHandoff = barReleased(version, epoch);
  else if (letGo(bar, origin(), driver.focus) && bar.isFocused())
    voiceHandoff = voiceReleased(previous, version, epoch);
}
// A Mac, X11 and GNOME give it back the way they do for a typed request.
async function barReleased(version, token) {
  const current = () =>
    token === epoch && version === barFocusVersion && !bar.isDestroyed();
  try {
    await release();
    for (let i = 0; i < 10 && current() && bar.isFocused(); i++)
      await delay(40);
    return current() && !bar.isFocused();
  } catch {
    return false;
  }
}
// Hyprland can report success before XWayland delivers the blur. Never
// release focus for a stale turn or dispatch a key on a successful exit
// code alone. The batch still checks its own target before each key.
async function hyprlandReleased(version, signal) {
  const current = () =>
    !signal.aborted && version === barFocusVersion && !bar.isDestroyed();
  try {
    const active = await driver.activeWindow(signal);
    if (!current() || !bar.isFocused() || active?.pid !== process.pid)
      return false;
    await driver.release(signal);
    for (let i = 0; i < 10 && current() && bar.isFocused(); i++)
      await delay(40);
    if (!current() || bar.isFocused()) return false;
    const target = await driver.activeWindow(signal);
    return (
      current() && !bar.isFocused() && !!target && target.pid !== process.pid
    );
  } catch {
    return false;
  }
}
// People can click the bar between two spoken requests, or while they speak.
// Nothing is running then, so it isn't a takeover. The bar keeps the keyboard
// until they speak again, or until the request they're saying starts. If
// they typed in it, such as in Settings, it stays there. Their next letters must
// not end up in another app, so the request pauses instead.
function barFocused() {
  // Hyprland did this while the bar came back, and it's being undone.
  if (visibility?.handoff?.expected) return;
  barFocusVersion++;
  // Refocusing during work must pause it. Remember the click for the
  // *next* spoken request only, if the person hasn't started typing.
  if (voice) holding = busy && !hearing ? "interrupted" : "clicked";
}
function barTyped({ type }) {
  if (driver.hypr && voiceHandoff && type === "keyDown") barFocusVersion++;
  if (
    type === "keyDown" &&
    (holding === "clicked" || holding === "interrupted")
  )
    holding = false;
}
async function release() {
  await share();
  if (!bar || bar.isDestroyed()) return;
  const focused = bar.isFocused();
  if (mac && (focused || lastApp.forward)) {
    handedBack = performance.now();
    if (focused) bar.blur();
    await lastApp.restore(guard.signal, 3);
    // macOS can take a while, and the ring only starts to fade in after that.
    handedBack = performance.now();
    return;
  }
  if (!focused) {
    if (driver.gnome) await driver.release();
    return;
  }
  handedBack = performance.now();
  if (driver.hypr) {
    await driver.release();
    // The bar hears about it a little later. Until then, it wouldn't hide, and
    // it would be in the picture.
    for (let i = 0; i < 25 && !bar.isDestroyed() && bar.isFocused(); i++)
      await delay(10);
    return;
  }
  if (linux) {
    bar.hide();
    bar.showInactive();
    if (driver.gnome) await driver.release();
    return;
  }
  // Remember the window only if Windows agreed to give it the keyboard.
  let window;
  const forced = letGo(bar, origin(), (target) => {
    window = driver.focus?.(target) ? target : undefined;
  });
  return { forced, window };
}
function watchEscape() {
  if (!globalShortcut.isRegistered("Escape"))
    globalShortcut.register("Escape", () => {
      const now = Date.now();
      if (now - escapeTime < 1000) {
        stop();
        hideBar();
      } else {
        stop();
        watchEscape();
        clearTimeout(escapeTimer);
        escapeTimer = setTimeout(() => {
          if (!busy && !voice && !numbers.active)
            globalShortcut.unregister("Escape");
        }, 1050);
        end("note", tr("Stopped. Press Esc again to hide."));
      }
      escapeTime = now;
    });
}
function clearOverlay() {
  clearTimeout(clearMarks);
  clearTimeout(pointerTimer);
  if (overlay && !overlay.isDestroyed()) {
    overlay.hide();
    if (pointing || veiled) overlay.setContentProtection(false);
    pointing = veiled = kept = false;
    overlay.webContents.send("clear");
  }
}
const screenSource = (sources) =>
  workScreen.source(
    sources,
    windows
      ? (display) =>
          display.id === screen.getPrimaryDisplay().id
            ? driver.primaryScreen()
            : driver.screenNumber(monitorPixels(display))
      : undefined,
  );
const sharing = createShare(async () => {
  if (windowOnly.active) return windowOnly.source();
  const selected = driver.gnome && driver.portal.bounds;
  if (driver.gnome && !selected) return null;
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 0, height: 0 },
  });
  if (!driver.gnome) return screenSource(sources);
  return selected === driver.portal.bounds
    ? portalSource(sources, screen.getAllDisplays(), selected)
    : null;
});
// Without a chosen screen, a request works on the one with the window the person
// is in, or with their pointer if there is none. It stays there until it ends,
// so the picture, the checks and the input are always about the same screen.
// Between requests, live video follows the window, and never the pointer alone.
let placed,
  displayVersion = 0;
const pointerDisplay = () =>
  screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
const barDisplay = () => screen.getDisplayMatching(bar.getBounds());
// Undefined without a window, and null if it's unclear which screen it's on.
async function windowDisplay(signal = guard.signal, noted = false) {
  let frame;
  if (windows) {
    const window =
      noted || bar.isFocused()
        ? previous
        : await inFront(() => signal.throwIfAborted());
    frame = window && driver.frameOf?.(window);
    // Only the desktop and the taskbar say nothing about a display.
    if (
      window &&
      !frame &&
      !driver.desktop?.(window) &&
      !driver.passing?.(window)
    )
      return null;
  } else if (mac) {
    frame = topFrame();
    if (frame === null) return null;
  } else {
    frame = await x11Frame();
    if (frame === null) return null;
    if (frame && coversAll(frame)) return;
  }
  if (!frame) return;
  // Compare in the window's own units, also when two screens have different
  // scales. More than half of it must be on one screen.
  const [found] = workScreen.all().filter((display) => {
    const rect = areaOf(display);
    const overlap = (start, size) =>
      Math.max(
        0,
        Math.min(frame[start] + frame[size], rect[start] + rect[size]) -
          Math.max(frame[start], rect[start]),
      );
    return (
      2 * overlap("x", "width") * overlap("y", "height") >
      frame.width * frame.height
    );
  });
  return found ?? null;
}
// A command at the pointer is about what's under it, whatever has the keyboard.
const atPointer = (steps) =>
  steps.length === 1 &&
  steps[0].x == null &&
  (steps[0].action === "scroll" || steps[0].action.includes("click"));
const idleDisplay = () => !busy && executing === undefined && !reviewing();
// Run this on the right screen, unless the request ends first.
async function inPlace(run) {
  const token = epoch;
  await followScreen();
  if (token !== epoch) throw Error("Cancelled");
  return run();
}
async function followScreen({ pointer = false, idle = false } = {}) {
  if (!multiple() || !workScreen.automatic || numbers.active) return;
  const token = epoch;
  if (!idle && placed === token) return;
  const { signal } = guard;
  if (voiceHandoff && !(await voiceHandoff)) return;
  // When it's unclear, stay where it was. The checks before each input still
  // decide.
  let display = pointer
    ? undefined
    : await windowDisplay(signal).catch(() => null);
  if (display === undefined && !idle) display = pointerDisplay();
  if (
    signal.aborted ||
    token !== epoch ||
    numbers.active ||
    reviewing() ||
    (idle && !idleDisplay())
  )
    return;
  if (display) workOn(display);
  if (!idle) placed = token;
}
// The last two pictures for an AI, and the last two of the display before. A
// live conversation can still answer one of those.
let pictures = [];
let left = { pictures };
function workOn(display) {
  const from = shared();
  if (!workScreen.follow(display.id)) return false;
  displayVersion++;
  left = { pictures, display: from };
  pictures = [];
  // An open picture, and anything read from it, is about the other screen.
  guard.moved();
  sharing.end();
  releaseScreen();
  clearOverlay();
  return true;
}
// An app can open on another screen, or a link can bring a window forward there.
// Jarvis did that itself, so it goes on there, unless the person did something.
// It never opens or clicks anything again.
async function followedStep(action, { hand, atApp }) {
  const from = shared().id;
  const touched = () => {
    const now = guard.hands();
    return ["clicks", "strokes"].some(
      (k) => hand[k] != null && now[k] - hand[k] > (hand.own[k] ?? 0),
    );
  };
  // Linux doesn't say what the person clicked. Only an app that Jarvis just
  // opened is surely its own doing.
  if (hand.clicks == null && action !== "open") return false;
  const { signal } = guard;
  // An app can take a moment to come forward.
  for (let i = 0; i < (action === "open" ? 12 : 1); i++) {
    if (i) await delay(100);
    signal.throwIfAborted();
    if (touched()) return false;
    if (atApp && !atApp()) continue;
    const display = await windowDisplay(signal);
    signal.throwIfAborted();
    if (display && display.id !== from)
      return !touched() && !bar.isFocused() && workOn(display);
    if (atApp) return false;
  }
  return false;
}
function cancel({ keepWarm = true } = {}) {
  driven = null;
  spoken = false;
  clearThinkingBar();
  browser.cancel();
  // Words can interrupt before we know the whole command.
  guard.reset(numbers.active, { keepWarm });
  disarm();
  voiceHandoff = undefined;
  epoch++;
  placed = undefined;
  ui("cancel");
  if (!numbers.active) clearOverlay();
}
function stop(message = "") {
  history?.end("stopped");
  queue = [];
  const blocked = message && guard.blocked && guard.reason;
  windowOnly.clear();
  candidate = undefined;
  forgetLesson();
  setup?.stopTrial();
  numbers.clear();
  shortcuts.reset();
  clearTimeout(idleTimer);
  clearTimeout(escapeTimer);
  cancel({ keepWarm: false });
  sharing.end();
  pictures = [];
  left = { pictures };
  live?.close();
  live = null;
  // Ends GNOME's screen sharing. Only a new command or voice session opens it.
  driver.close?.();
  // Release the OCR pool with the session; a new one is built on demand.
  closeLabelWorker();
  voice = busy = waiting = holding = false;
  visibility?.cancelFocus?.();
  visibility?.restore(false);
  presence?.setToolTip("Jarvis");
  globalShortcut.unregister("Escape");
  ui("reset");
  if (blocked) {
    request = null;
    end("notice", unsure(tr, blocked, false));
  } else if (message) problem(message);
}
function listeningTip() {
  return liveModels[provider()] || provider() === "minicpm"
    ? tr("Jarvis · Sharing screen and microphone")
    : tr("Jarvis · Listening");
}
// Ran without the AI.
const ranHere = (request) =>
  !!request && (request.number !== undefined || isWorkflow(request.text));
function finish(message, kind = "done", how) {
  driven = null;
  spoken = false;
  clearThinkingBar();
  const here =
    lesson || request === null || (!request && voice) || ranHere(request);
  if (guard.doubtful || (here && guard.unverified)) {
    kind = "notice";
    // It held the rest back, because the keys would have gone somewhere else.
    if (here) request = null;
    else if (request) request.inspect = true;
    message =
      guard.lost && !here
        ? paused(tr("Paused · The target changed. Ask again."))
        : unsure(tr, guard.reason, !here);
  } else if (guard.unverifiedLaunch) {
    kind = "note";
    how = "unconfirmed";
    message = tr("Did that work?");
  }
  if (lesson && !lesson.editor) {
    request = null;
    if (
      guard.unverifiedLaunch ||
      kind === "notice" ||
      kind === "paused" ||
      (kind === "missed" && message)
    )
      forgetLesson();
    else if (lesson.failed) {
      forgetLesson();
      kind = "reply";
      message += "\n" + tr("Draft discarded. Use up to eight supported steps.");
    } else showProgress();
  }
  guard.reset(numbers.active, { keepWarm: true });
  restPointer();
  visibility?.restore();
  presence?.setToolTip(voice ? listeningTip() : "Jarvis");
  disarm();
  voiceHandoff = undefined;
  placed = undefined;
  busy = waiting = false;
  if (holding === "interrupted") holding = "clicked";
  history?.end(how ?? (["reply", "note"].includes(kind) ? "done" : kind));
  desk?.send("history");
  end(kind, message, how);
  ui("busy", false);
  if (!voice) rest();
}
// Nothing runs and nobody talks. The conversation stays for a follow-up.
function rest() {
  if (!numbers.active) globalShortcut.unregister("Escape");
  releaseScreen();
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    live?.close();
    live = null;
  }, 90000);
}
// The history says how long a picture of the screen took.
async function looking(picture) {
  const began = performance.now();
  const frame = await picture;
  history?.looking(performance.now() - began);
  return frame;
}
// One press of the microphone is for one request. Without this, everything that
// is said in the room afterwards would be another one, and cut the first short.
// A live conversation goes on until Stop, and so does it for people who want that.
const staysOn = () => config.keepListening === true || isLive(provider());
// The request under way was spoken, so people can go on typing elsewhere.
let spoken = false;
function closeEars() {
  if (!voice || staysOn()) return;
  voice = false;
  spoken = true;
  clearTimeout(silence);
  // The next step would wait for the end of a sound that never comes now.
  live?.speech?.reset();
  presence?.setToolTip(tr("Jarvis · Working"));
  ui("ears");
}
// Nobody said anything after all.
const patience = 12000;
let silence;
function awaitWords(wait = patience) {
  clearTimeout(silence);
  if (staysOn() || !live?.speech) return;
  silence = setTimeout(() => {
    if (!voice || busy) return;
    if (live?.speech?.active) return awaitWords(2000);
    stop();
  }, wait);
}
// They let go of the talk keys and have their answer, so the microphone is off.
function hush() {
  if (!voice) return;
  voice = waiting = false;
  presence?.setToolTip("Jarvis");
  if (!busy) rest();
}
// Only monitor physical input while a model is deciding what to do.
const cursor = () =>
  compositor ? driver.cursor() : screen.getCursorScreenPoint();
// On a Mac and on Windows, Jarvis has its own pointer, so people can keep
// using their mouse. On Linux it still drives the only one there is. It waits
// until that rests, and a hand on the mouse during a click takes over.
const ownPointer = !linux;
const pointer = new Pointer({
  driver,
  cursor: () =>
    windows ? driver.cursorPixels() : screen.getCursorScreenPoint(),
  toScreen:
    linux && !compositor ? (p) => screen.dipToScreenPoint(p) : undefined,
  drives: () =>
    ownPointer && workMode(config.mode) === "drive"
      ? { careful: 40, normal: 16, fast: 8 }[paceName(config)]
      : 0,
  moved() {
    if (!pointer.drives()) return;
    driven = watchMovement(config.pointerMode);
    driven(screen.getCursorScreenPoint());
  },
});
// In Drive, a hand on the mouse takes over once Jarvis has moved it.
let driven = null;
const tookWheel = () =>
  !!pointer.drives() && !!driven?.(screen.getCursorScreenPoint());
const tookMouse = (from, to) =>
  !ownPointer && movedDuringAction(config.pointerMode, from, to);
// When the person last moved the shared pointer, as far as we saw.
let mouseMoved = -Infinity;
let strayed;
// Where the shared pointer was right after Jarvis's last click.
let parked = null;
const samePlace = (a, b) => a.x === b.x && a.y === b.y;
// On X11, whether nobody used the mouse or keyboard since then.
const unusedSince = idleSince({
  exact: x11Idle(),
  seconds: () => powerMonitor.getSystemIdleTime(),
  delay,
});
// Its next move counts from here. Jarvis's own moves aren't the person's.
function watchPointer(place) {
  strayed = watchMovement(config.pointerMode);
  strayed(place);
}
function sawPointer(place) {
  // A first look can't tell a resting pointer from a moving one.
  if (strayed && !strayed(place)) return;
  mouseMoved = performance.now();
  watchPointer(place);
}
// Somebody can be dragging a file, and Linux doesn't say if a button is down.
// Jarvis takes the pointer only once it rests, and gives up after 5 seconds.
async function pointerRests(check) {
  const deadline = performance.now() + 5000;
  for (;;) {
    const place = await check();
    const now = performance.now();
    if (now - mouseMoved >= 250) return place;
    if (now >= deadline) throw Error("Paused · You took control");
    await delay(40);
  }
}
let monitor, voiceStrokes;
// A whole keystroke can fit between two timer ticks. Only compare counts
// while the model is working, never across our own keys or an approval.
const typedDuringVoice = () =>
  voiceStrokes != null && driver.strokes() !== voiceStrokes;
function disarm() {
  clearInterval(monitor);
  monitor = null;
  voiceStrokes = null;
  hearing = false;
}
function arm() {
  handBack();
  disarm();
  if ((voice || spoken) && ownPointer) {
    countInput();
    voiceStrokes = driver.strokes?.();
  }
  let reading = false;
  const id = (monitor = setInterval(
    async () => {
      if (reading) return;
      reading = true;
      let typing, failed;
      try {
        if (voiceHandoff) failed = !(await voiceHandoff);
        if (id !== monitor) return;
        const place = !ownPointer && (await cursor());
        if (id !== monitor) return;
        if (place) sawPointer(place);
        if (visibility?.handoff) {
          const attempt = visibility.handoff;
          failed ||= !(await attempt.promise);
          if (id !== monitor) return;
          if (attempt !== visibility.handoff) return;
          if (failed) visibility.cancelFocus();
        }
        if (bar.isDestroyed()) return disarm();
        typing = driver.typing() || typedDuringVoice();
        if (typing && !pointer.drives() && ownPointer && !bar.isFocused()) {
          // Keep following the request, but reserve the keyboard for the
          // person until the turn ends, including gaps between keystrokes.
          const separate =
            guard.concurrent ||
            (voice || spoken
              ? (await guard.focused())?.frame
              : multiple() && (await guard.otherScreen()) === true);
          if (separate) {
            if (id !== monitor) return;
            guard.concurrent = true;
            typing = false;
          }
        }
      } catch (e) {
        if (id === monitor) stop(e.message);
        return;
      } finally {
        reading = false;
      }
      if (id !== monitor) return;
      if (bar.isDestroyed()) return disarm();
      if (failed || typing || tookWheel() || bar.isFocused()) {
        // A local lookup can still be waiting before a client exists.
        if (live) live.interrupt();
        else cancel();
        if (typing && !bar.isFocused() && driver.keyStuck?.())
          finish(
            paused(
              tr(
                "A key is still held down. Press Ctrl, Shift and Alt once, then choose Carry on.",
              ),
            ),
            "notice",
          );
        else finish(tr("Paused. You took over."), "paused");
      }
    },
    driver.hypr ? 140 : 45,
  ));
}
// GNOME's latest picture can still show the bar after it's gone.
function barLeaves(seen) {
  let area = null;
  try {
    area = coverage(bar.getBounds(), shared());
    if (!area) return; // It's on another display.
  } catch {
    // Without its place, the next picture only waits for a moment.
  }
  driver.leaving(seen ? area : null);
}
let requestId = 0;
const requests = new Map();
ipcMain.on("result", (event, id, value, error) => {
  if (fromBar(event)) requests.get(id)?.(value, error);
});
async function capture(signal) {
  const output = await driver.monitor(signal);
  signal?.throwIfAborted();
  const shot = await driver.screenshot(output.name, signal);
  signal?.throwIfAborted();
  const img = driver.gnome
    ? nativeImage.createFromBitmap(shot.image, {
        width: shot.width,
        height: shot.height,
      })
    : nativeImage.createFromBuffer(shot);
  if (img.isEmpty()) throw Error("No screen image from the desktop.");
  return img;
}
// Every picture of the screen, without Jarvis's own pointer in it.
const media = (kind, arg) =>
  unseen && kind !== "record"
    ? unseen.read(() => takeMedia(kind, arg))
    : takeMedia(kind, arg);
async function takeMedia(kind, arg) {
  if (!windowOnly.active) return captureMedia(kind, arg);
  if (kind !== "frame" && kind !== "zoom") throw Error(unsupported);
  return windowOnly.read(() => captureMedia(kind, arg));
}
// Windows 11 26H2 can refuse live video of the screen to an app like this one,
// even if its settings allow it. Until the screen is released, take a new
// picture each time instead. Never go around somebody's own choice there.
const refused =
  "Jarvis couldn’t see the screen. Check screen capture in Windows Settings.";
let stills = false;
function releaseScreen() {
  stills = false;
  ui("release");
}
async function still() {
  const display = shared();
  const { width, height } = monitorPixels(display);
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width, height },
  });
  if (shared().id !== display.id) throw Error("Display changed. Ask again.");
  const img = screenSource(sources)?.thumbnail;
  if (!img || img.isEmpty()) throw Error(refused);
  return img;
}
// Where password managers are on the shared screen. Linux can't say.
const vaultNames = new Map();
function vaultsNow() {
  if (config.hideVaults === false || windowOnly.active || linux) return [];
  let list;
  try {
    list = mac
      ? require("./controls/window-mac").inView(process.pid)
      : driver.windowsInView().map((window) => {
          const { pid } = window;
          if (!vaultNames.has(pid)) {
            if (vaultNames.size > 500) vaultNames.clear();
            vaultNames.set(pid, programOf(pid));
          }
          return { ...window, name: vaultNames.get(pid) };
        });
  } catch {
    // Without the list, at least never show the one that is in use.
    const app = frontApp();
    if (app && isVault({ name: app.id, bundle: app.id }))
      throw Error("Close your password manager first.");
    return [];
  }
  return vaultAreas(list ?? [], screenArea());
}
// The names of its buttons and entries stay here too.
function vaultInUse() {
  const app = config.hideVaults === false ? null : frontApp();
  return !!app && isVault({ name: app.id, bundle: app.id });
}
const screenArea = () => (windows ? monitorPixels(shared()) : shared().bounds);
function cover(picture, areas, region) {
  const img = nativeImage.createFromDataURL(picture);
  const { width, height } = img.getSize();
  const painted = nativeImage.createFromBitmap(
    paint(img.toBitmap(), width, height, areas, region),
    { width, height },
  );
  return picture.startsWith("data:image/png")
    ? painted.toDataURL()
    : jpeg(painted, 85, Infinity);
}
const captureMedia = (kind, arg) =>
  takeCovered(kind, arg, {
    find: vaultsNow,
    take: () => rawMedia(kind, arg),
    cover,
  });
async function rawMedia(kind, arg) {
  if (driver.gnome && kind === "record") shared();
  if (kind === "record") return fromStream(kind, arg);
  if (compositor) return part(await capture(), kind, arg);
  if (stills) return part(await still(), kind, arg);
  try {
    return await fromStream(kind, arg);
  } catch (error) {
    if (error.message !== refused || windowOnly.active || capturesOff())
      throw error;
    const token = epoch;
    const img = await still();
    if (token === epoch) stills = true;
    return part(img, kind, arg);
  }
}
function part(img, kind, arg) {
  if (kind === "zoom") return compositorDetail(img, arg);
  if (kind !== "crop") return jpeg(img);
  const { width, height } = img.getSize();
  return img
    .crop({
      x: Math.floor((width * arg.x) / 1000),
      y: Math.floor((height * arg.y) / 1000),
      width: Math.max(1, Math.floor((width * arg.w) / 1000)),
      height: Math.max(1, Math.floor((height * arg.h) / 1000)),
    })
    .toDataURL();
}
function fromStream(kind, arg) {
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    // Don't say that it timed out. That would read like a lost connection.
    const timer = setTimeout(
      () => requests.get(id)?.(null, "Jarvis couldn’t see the screen."),
      25000,
    );
    requests.set(id, (value, error) => {
      clearTimeout(timer);
      requests.delete(id);
      if (error) reject(Error(error));
      else resolve(value);
    });
    ui("media", {
      id,
      kind,
      arg,
      windowOnly: windowOnly.active,
      fresh: driver.gnome && kind === "record",
    });
  });
}
// The overlay needs only the offset on its own screen. Keep the native
// desktop origin and any accessibility data in the main process.
function sendMark(step, point, bounds) {
  if (!point) return overlay.webContents.send("mark", step);
  const x = point.x - bounds.x,
    y = point.y - bounds.y;
  if (!(x >= 0 && y >= 0 && x < bounds.width && y < bounds.height))
    throw Error("Display changed. Ask again.");
  overlay.webContents.send("mark", step, { x, y });
}
// Marks from an earlier request can still be up on another screen.
function coverScreen() {
  const { bounds } = shared();
  const now = overlay.isVisible() && overlay.getBounds?.();
  if (now && ["x", "y"].every((k) => now[k] === bounds[k])) return;
  overlay.setBounds(bounds);
  // Between displays with another scale, Windows sizes a window for the old one.
  if (windows && multiple()) overlay.setBounds(bounds);
}
function mark(s, center) {
  if (!overlay || overlay.isDestroyed()) return;
  redraw?.leave();
  coverScreen();
  // Kept out of the AI's pictures, like the pointer.
  if (config.drawingsSeen === false && s.action !== "numbers") {
    veiled = true;
    overlay.setContentProtection(true);
    unseen?.show();
  }
  overlay.showInactive();
  if (windows && s.action === "label") {
    const bounds = monitorPixels(shared());
    sendMark(s, center ?? gridPoint(bounds, s), bounds);
  } else sendMark(s);
  clearTimeout(clearMarks);
  clearTimeout(pointerTimer);
  kept = s.action === "erase" && !s.name ? false : kept || !!s.keep;
  // The ones to keep stay until Esc, the next request or an eraser.
  if (s.action !== "numbers")
    clearMarks = setTimeout(
      () =>
        kept
          ? overlay.webContents.send("mark", { action: "fade" })
          : clearOverlay(),
      7000,
    );
}
// Jarvis's own pointer glides to where it's about to act. It's kept out of
// screenshots, or the check that nothing changed there would see it.
let pointing = false,
  veiled = false,
  kept = false,
  pointerTimer,
  redraw,
  unseen;
async function showPointer({ x, y }, point, bounds) {
  if (!overlay || overlay.isDestroyed()) return;
  redraw?.leave();
  clearTimeout(pointerTimer);
  clearTimeout(clearMarks);
  coverScreen();
  if (!pointing && overlay.isVisible()) unseen?.leave();
  pointing = true;
  overlay.setContentProtection(true);
  unseen?.show();
  overlay.showInactive();
  const pace =
    { slow: "careful", fast: "fast" }[config.pointerPace] || paceName(config);
  sendMark({ action: "pointer", x, y, pace }, windows && point, bounds);
  await delay(paceOf({ pace }).glide);
}
function tapPointer() {
  if (!pointing) return;
  unseen?.show();
  overlay.webContents.send("mark", { action: "tap" });
}
// It stays between steps and leaves soon after the work ends.
function restPointer() {
  if (!pointing) return;
  clearTimeout(pointerTimer);
  pointerTimer = setTimeout(clearOverlay, 900);
}
const installed = new InstalledApps({
  target: (file) => shell.readShortcutLink(file).target,
  desktop: () => app.getPath("desktop"),
  added: () => config.apps ?? [],
});
const namedBrowser = () => request?.browser ?? browserIn(request?.text);
// In the browser they named, or in the one from Settings, or in the one that's in
// front, or in the one that Windows uses.
async function openPage(href, said = namedBrowser()) {
  if (!windows || !isPage(href)) return void (await shell.openExternal(href));
  const label = browserLabel(said);
  if (!label && config.browser) return openOwn(href);
  const front = frontApp()?.id.toLowerCase();
  const browser = label
    ? said
    : { "msedge.exe": "edge", "chrome.exe": "chrome" }[front];
  if (windowsApps.includes(browser))
    try {
      return await openWindowsApp(browser, { address: href });
    } catch (error) {
      if (!(error instanceof NotFound)) throw error;
    }
  if (!label) return void (await shell.openExternal(href));
  const found = await installed.browser((name) => brandIn(name) === said);
  if (!found) throw missing(label, { complete: installed.complete }, tr);
  return openInstalled(found, { href });
}
async function openOwn(href) {
  const { name, file } = config.browser;
  const found = installed.exists(file)
    ? { name, run: file }
    : await installed.browser((one) => one === name);
  if (!found) {
    write({ ...config, browser: undefined });
    refreshSettings();
    throw browserGone(tr, name);
  }
  return openInstalled(found, { href });
}
// An AI that opens some browser gets the one from Settings, unless they named
// the other one themselves.
function browserFor(name) {
  if (!config.browser || !knowsWords() || !isBrowserName(name)) return name;
  const brand = brandIn(name);
  const named = [request.browser, ...brandsIn(request.text)];
  return brand && named.includes(brand) ? name : "browser";
}
// By its name, from the places where Windows keeps its apps. It opens exactly
// that one, or none.
async function openByName(name, browser = namedBrowser()) {
  const site = webApps[name];
  if (site && browser) {
    const front = frontApp();
    if (isBrowser(front?.id) && showsSite(front.title, site)) return front.id;
    return openPage(site.address, browser);
  }
  if (windowsApps.includes(name))
    try {
      return await openWindowsApp(name);
    } catch (error) {
      if (!(error instanceof NotFound)) throw error;
    }
  const { app: found, like } = await installed.look(name);
  // “Open YouTube” names a site, also when the AI leaves out the address.
  const called = knowsWords() && siteCalled(name);
  if (!found && called && asksWeb(request.text)) return openPage(called);
  if (!found) throw missing(name, { like, complete: installed.complete }, tr);
  return openInstalled(found, {
    openPath: shell.openPath,
    openExternal: shell.openExternal,
  });
}
// “spotify:” does nothing when Spotify isn't there, or offers the Store.
const byName = (name) =>
  windows &&
  !isAddress(name) &&
  !folders.includes(name) &&
  (!programs[name]?.[1] || !!webApps[name]);
async function openProgram(name, browser, page) {
  if (isAddress(name)) return openPage(name, browser);
  if (name === "browser" && config.browser)
    return openPage(programs.browser[1], "browser");
  if (folders.includes(name)) {
    const error = await shell.openPath(app.getPath(name));
    if (error) throw Error("Could not open the " + name + " folder.");
    return;
  }
  if (linux) {
    await driver.launch(name);
    return;
  }
  if (byName(name)) return openByName(name, browser);
  const target = programs[name][mac ? 0 : 1];
  if (mac) {
    await promisify(execFile)("/usr/bin/open", ["-a", target]);
    return target + ".app";
  }
  if (target.endsWith(".exe")) {
    await new Promise((resolve, reject) => {
      const child = require("node:child_process").spawn(target, [], {
        detached: true,
        stdio: "ignore",
      });
      child.once("error", reject);
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
    });
    // calc.exe hands off to a packaged app with a different executable.
    if (target !== "calc.exe") return target;
  } else await shell.openExternal(target + (page ?? ""));
}
function programInFront(expected) {
  const app = frontApp();
  return mac
    ? app?.file === expected
    : app?.id.toLowerCase() === expected.toLowerCase();
}
// calc.exe hands over to one of these, or to the frame around a Store app.
// A window that was there before says nothing.
const calculators =
  /^(?:calculator(?:app)?|win32calc|applicationframehost)\.exe$/i;
const calculator = (before) => {
  const now = frontApp()?.id;
  return (
    calculators.test(now) &&
    (now !== before.app || frontNow() !== before.window)
  );
};
// A Store app doesn't say which program it is. Its name says enough, or a new
// window in the frame that some of them share.
function cameUp(name, before) {
  const now = frontApp()?.id.toLowerCase() ?? "";
  if (/^applicationframehost\.exe$/.test(now))
    return frontNow() !== before.window;
  const words = plain(name).split(" ");
  return words.some((word) => word.length > 2 && now.includes(word));
}
// A browser came forward, or the one in front shows another page.
function newPage({ app, title }) {
  const now = frontApp();
  return isBrowser(now?.id) && (now.id !== app || now.title !== title);
}
// A folder or Store app can be handed off without identifying
// the receiving app. Don't take a screenshot to confirm a local command.
async function openLocal(name, signal, { browser, page } = {}) {
  const { id, title } = frontApp() ?? {};
  const before = { app: id, window: frontNow(), title };
  const expected = await openProgram(name, browser, page);
  signal.throwIfAborted();
  const site = windows && isPage(name);
  const there = () =>
    site
      ? newPage(before)
      : expected
        ? programInFront(expected)
        : name === "calculator"
          ? calculator(before)
          : cameUp(name, before);
  // Give a cold start a moment. Only re-read the app in front, never launch
  // again or send input to find out whether the handoff worked.
  for (
    let i = 0;
    (expected || site || byName(name) || name === "calculator") && i < 20;
    i++
  ) {
    await delay(200);
    signal.throwIfAborted();
    if (there()) return;
  }
  guard.unverifiedLaunch = true;
}
// Whether opening this app brings back a window that's in front already. On
// Windows, most apps open another one, and text has to wait for that.
function alreadyThere(name) {
  const target = programs[name]?.[mac ? 0 : 1];
  const app = target && frontApp();
  if (!app) return false;
  if (mac) return app.file === target + ".app";
  return (
    app.id.toLowerCase() === target.replace(/:$/, ".exe") && /:$/.test(target)
  );
}
// What the bar says while something happens. Never the words being typed.
function doing({ action, text }) {
  if (action === "open" && isAddress(text))
    return tr("Opening {name}", { name: shown(text).name });
  if (action === "open")
    return tr("Opening {name}", {
      name: text.replace(/^\w/, (c) => c.toUpperCase()),
    });
  return tr(
    {
      move: "Moving the mouse",
      click: "Clicking",
      drag: "Dragging",
      double_click: "Clicking",
      right_click: "Clicking",
      type: "Typing",
      press: "Pressing keys",
      scroll: "Scrolling",
      copy_region: "Taking a screenshot",
      record: "Recording",
    }[action] || "Working",
  );
}
// Connections report these steps in English. Anything else is a reply that
// is still being written.
const steps = {
  "Transcribing locally…": "Working",
  "Looking…": "Looking at your screen",
  "Thinking…": "Thinking",
  "Thinking locally…": "Thinking",
  "Checking…": "Checking the result",
  "Connecting to ChatGPT…": "Connecting to ChatGPT",
};
function progress(text) {
  if (text === "Listening…") return ui("listening");
  if (Object.hasOwn(steps, text)) return status(tr(steps[text]));
  ui("answering", text);
}
let executing;
// A foreground capture can hide Stop for the entire model round trip. Give
// quick replies a chance to finish, then restore only a bar we parked.
let thinkingTimer, beforeNextStep;
function clearThinkingBar() {
  clearTimeout(thinkingTimer);
  beforeNextStep = undefined;
}
function hideThinkingBar() {
  const hide = beforeNextStep;
  clearThinkingBar();
  return hide?.();
}
// Count the person's clicks and keys as they come, from the first picture until
// nothing is running and the microphone is off. A Mac does that itself. Windows forgets a short click that
// brought another window to the front.
let counting;
function countInput() {
  if (counting || process.platform !== "win32") return;
  counting = setInterval(() => {
    driver.clicks?.();
    driver.strokes?.();
    if (busy || voice || executing !== undefined) return;
    clearInterval(counting);
    counting = undefined;
  }, 10);
  counting.unref?.();
}
async function act(steps, localOnly = false, checkCapture) {
  validate(steps);
  if (!steps.every((s) => s.action === "wait" || marks.includes(s.action)))
    acted = true;
  const current = lesson;
  if (!current || current.editor)
    return runBatch(steps, localOnly, undefined, checkCapture);
  const token = epoch;
  try {
    const result = await runBatch(steps, localOnly, undefined, checkCapture);
    if (current === lesson && token === epoch) {
      if (guard.unverified || guard.unverifiedClick || guard.skipped)
        current.failed = true;
      else current.add(steps);
    }
    return result;
  } catch (error) {
    current.failed = true;
    throw error;
  }
}
// A workflow resolves names as the desktop changes. Keep ownership of the
// desktop and the expected pointer for the entire sequence, including waits.
async function runBatch(steps, localOnly, resolveStep, checkCapture) {
  if (request?.readOnly) throw Error("Look again only checks the result.");
  if (executing === epoch || reviewing())
    throw Error("Paused · Another action is pending.");
  const token = (executing = epoch);
  const progress = { index: 0, result: "" };
  const logged = () => progress.logged?.();
  countInput();
  try {
    const hiding = hideThinkingBar();
    if (hiding) await hiding;
    if (token !== epoch || reviewing()) throw Error("Cancelled");
    try {
      const own = localOnly || resolveStep || !knowsWords();
      if (!own) request.front ??= frontApp()?.id ?? "";
      const said = await execute(
        steps,
        localOnly,
        resolveStep,
        checkCapture,
        progress,
      );
      if (!own && token === epoch && wentToBrowser())
        throw needsBrowser(tr, { opened: true, own: ownBrowser() });
      return said;
    } catch (error) {
      progress.logged?.(false);
      if (error instanceof Halt) {
        if (token === epoch) halted(error);
        throw Error("Cancelled");
      }
      // Only an AI that looks at the result can decide again.
      const ai = !localOnly && !resolveStep && checkCapture;
      const again = ai && token === epoch && !reviewing();
      const ran = steps.slice(0, progress.index);
      const said = again && (await guard.lookAgain(error, ran));
      if (!said || token !== epoch) throw error;
      // What it learned about the steps before still counts.
      return [progress.result, said].filter(Boolean).join(" ");
    }
  } finally {
    logged();
    if (executing === token) executing = undefined;
  }
}
const contains = ({ x, y, width, height }, point) =>
  point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
// The middle of the window in use, as a step has it. Null if that isn't clear.
async function windowMiddle(bounds) {
  const at = await guard.focused();
  const frame = at?.frame;
  if (!frame) return null;
  const middle = (from, size) =>
    (Math.max(0, from) + Math.min(1000, from + size)) / 2;
  const x = middle(frame.x, frame.w),
    y = middle(frame.y, frame.h);
  return contains(bounds, gridPoint(bounds, { x, y })) ? { x, y } : null;
}
const needsAccess = "Allow Accessibility in Settings to control apps.";
const trusted = () => systemPreferences.isTrustedAccessibilityClient(false);
// The same without waiting, or null. Only Windows can tell at once.
function frontNow() {
  const window = process.platform === "win32" && driver.active();
  return window && !driver.passing?.(window) ? window : null;
}
// The window that has the keyboard, once Windows has finished moving it.
const inFront = (check, expected) =>
  foreground(driver.active, check, delay, {
    expected,
    passing: driver.passing,
  });
async function keyboardTarget(signal, check, expected) {
  signal.throwIfAborted();
  let target;
  if (process.platform === "win32") target = await inFront(check, expected);
  else if (mac) target = await settledWindow(frontWindow, expected, delay);
  else if (driver.keyboardTarget) target = await driver.keyboardTarget(signal);
  else return null;
  signal.throwIfAborted();
  if (!target) throw Error("Paused · The target changed. Ask again.");
  return target;
}
// Choosing a screen or pausing ends the previous Windows reader. A picture
// can't wait for a cold reader, but an input must get a fresh answer. Pausing
// immediately would close the new reader on every attempt to carry on.
async function screenForInput(signal) {
  const starting = windows && guard.access.warm?.(signal);
  // The reader is needed only if Windows can't tell by itself.
  if (!starting || (await windowFrame())) return guard.otherScreen();
  const version = barFocusVersion;
  const before = guard.hands();
  const target = await inFront(() => signal.throwIfAborted());
  const ready = await starting;
  signal.throwIfAborted();
  if (!ready) throw Error(needsFocus);
  const away = await guard.otherScreen();
  signal.throwIfAborted();
  const now = guard.hands();
  if (
    bar.isFocused() ||
    version !== barFocusVersion ||
    !target ||
    target !== driver.active() ||
    now.clicks !== before.clicks ||
    driver.pressing()
  )
    throw Error("Paused · You took control");
  if (now.strokes !== before.strokes || driver.typing()) {
    if (!(voice || spoken) || pointer.drives())
      throw Error("Paused · You took control");
    guard.concurrent = true;
  }
  return away;
}
// Something was heard, and it could be “stop” or a door. Find out before the
// next step. A clip ends by itself, and so does turning it into text.
async function soundsClear(signal) {
  while (live?.speech?.unclear) {
    await delay(25);
    signal.throwIfAborted();
  }
}
// The steps that a dry run or a guide has shown. They end the request, because
// the AI has nothing new to see and could only ask for them again.
let showed = "";
async function rehearsal(steps, mode, signal, token) {
  const lines = [];
  const still = () => {
    signal.throwIfAborted();
    if (token !== epoch) throw Error("Cancelled");
  };
  // Without an answer about a button's name, the note says “here”.
  const items = await guard.map().catch(() => []);
  const field = (await guard.focused().catch(() => null))?.field;
  still();
  const told = await rehearse(steps, mode, {
    tr,
    front: () => guard.front(),
    field: () => field,
    log: (step) => history?.step(step, false),
    find: ({ x, y }) => hit(items, x, y),
    show: async (step, alone) => {
      still();
      if (alone && overlay && !overlay.isDestroyed())
        overlay.webContents.send("clear");
      if (alone) lines.push(step.text);
      mark(step);
    },
    pause: async () => {
      await delay(paceOf(config).show);
      still();
    },
  });
  showed = lines.join("\n");
  return told;
}
async function execute(steps, localOnly, resolveStep, checkCapture, progress) {
  checkCapture?.();
  if (windowOnly.active) scopedBatch(steps);
  if (typedDuringVoice()) {
    if (pointer.drives()) throw Error("Paused · You took control");
    guard.concurrent = true;
  }
  disarm();
  if (!localOnly) shortcuts.reset();
  showed = "";
  const token = epoch;
  const { signal } = guard;
  if (voiceHandoff) {
    const ready = await voiceHandoff;
    signal.throwIfAborted();
    if (!ready) throw Error("Paused · You took control");
  }
  const mode = workMode(config.mode);
  if (!works(mode)) {
    acted = false;
    // Nothing it saved was ever tried.
    if (lesson && !lesson.editor) lesson.failed = true;
    const told = await rehearsal(steps, mode, signal, token);
    return localOnly || resolveStep ? tr(notes[mode]) : told;
  }
  const usePixels =
    windows &&
    (!!resolveStep ||
      steps.some(
        ({ action }) =>
          action.includes("click") || action === "move" || action === "scroll",
      ));
  let inputDisplay = usePixels && shared();
  const area = () =>
    inputDisplay ? monitorPixels(inputDisplay) : shared().bounds;
  let bounds = compositor ? await driver.monitor() : area();
  const position = inputDisplay ? pointer.cursor : cursor;
  const checkDisplay = () => {
    if (!inputDisplay) return;
    const current = shared();
    const now = monitorPixels(current);
    if (
      current.id !== inputDisplay.id ||
      current.scaleFactor !== inputDisplay.scaleFactor ||
      current.rotation !== inputDisplay.rotation ||
      ["x", "y", "width", "height"].some((k) => bounds[k] !== now[k])
    )
      throw Error("Display changed. Ask again.");
  };
  const split = multiple();
  // “Click” and “scroll down” are about what's under the pointer. No keys are
  // sent, so it doesn't matter which screen the keyboard is on.
  const pointed =
    split && localOnly && workScreen.automatic && atPointer(steps);
  const checkPoint = (point) => {
    if (!contains(bounds, point)) throw Error(needsFocus);
  };
  let background = false,
    physical = false,
    away = false,
    // On Linux, the shared pointer is Jarvis's until this step is done.
    steering = false;
  let atApp,
    typedIn,
    returned,
    last = await position(),
    result = "";
  const check = async (reviewed = false) => {
    checkCapture?.();
    if (token !== epoch) throw Error("Cancelled");
    // The question just closed. Its app may not have the keyboard back yet.
    if (reviewed && process.platform === "win32") await inFront(() => check());
    if (windowOnly.active) await windowOnly.verify();
    if (split && physical && !pointed && (await guard.otherScreen()) !== away)
      throw Error(needsFocus);
    // Read the pointer after any pending release, then verify which window
    // owns the keyboard. Both compositor lookups can take time.
    const attempt = visibility?.handoff;
    if (attempt) {
      await attempt.promise;
      signal.throwIfAborted();
    }
    const current = await position();
    checkDisplay();
    if (attempt !== visibility?.handoff)
      throw Error("Paused · You took control");
    if (attempt || returned) {
      const ready = await visibility.returned(signal, returned);
      signal.throwIfAborted();
      if (!ready) {
        if (attempt && attempt === visibility.handoff) visibility.cancelFocus();
        throw Error("Paused · You took control");
      }
      if (ready !== true) returned = ready;
    }
    if (!ownPointer && (reviewed || !steering)) last = current;
    if (!ownPointer && !steering) sawPointer(current);
    checkCapture?.();
    if (token !== epoch) throw Error("Cancelled");
    if (
      (steering && tookMouse(last, current)) ||
      tookWheel() ||
      bar.isFocused() ||
      (driver.typing() && !background && (physical || !guard.concurrent))
    )
      throw Error("Paused · You took control");
    return current;
  };
  // The work went on to another screen. An AI hasn't seen it yet, so it looks
  // before the next step. A workflow finds its next button there by itself.
  const relocated = (index) => {
    if (inputDisplay) inputDisplay = shared();
    bounds = area();
    if (!checkCapture) return false;
    result =
      "The window is on another display now, and the next image shows that display." +
      (index + 1 < steps.length ? " Remaining actions were skipped." : "");
    return true;
  };
  for (const [index, step] of steps.entries()) {
    progress.logged?.();
    const kept = history?.step(step);
    const drawn = tracker.step(step);
    let told = localOnly || !!resolveStep,
      button;
    const logged = (worked = true) => {
      if (worked && !told) trail(step, button);
      told = true;
      kept?.(worked);
      drawn(worked);
    };
    Object.assign(progress, { index, result, logged });
    await soundsClear(signal);
    away = background = physical = false;
    if (steering) watchPointer(last);
    steering = false;
    let s = step;
    if (resolveStep) {
      await check();
      s = await resolveStep(step, check);
      await check();
      if (!s) continue;
      validate([s]);
      if (windowOnly.active) scopedBatch([s]);
    }
    const a = s.action;
    if (token !== epoch) throw Error("Cancelled");
    const pointerInput = a.includes("click") || a === "scroll";
    physical =
      pointerInput || ["press", "type", "move", "open", "drag"].includes(a);
    if ((voice || spoken) && ownPointer && !pointer.drives() && driver.typing())
      guard.concurrent = true;
    // Without a place, it means where the person is pointing.
    if (!ownPointer && pointerInput && s.x == null) {
      await pointerRests(check);
      steering = true;
    }
    if (split && physical) {
      // Without it, a Mac can't say which window has the keyboard either.
      if (mac && a !== "open" && !trusted()) throw Error(needsAccess);
      away = !pointed && (await screenForInput(signal));
      signal.throwIfAborted();
      // On Linux there's only one pointer, and no way to press a button in a
      // window behind the one in use.
      if (away == null || (away && linux)) throw Error(needsFocus);
      if (pointerInput && s.x == null) {
        // The AI can ask to scroll while the pointer rests on another screen.
        const middle =
          !localOnly && a === "scroll" && !contains(bounds, last)
            ? await windowMiddle(bounds)
            : null;
        if (middle) s = { ...s, ...middle };
        else checkPoint(last);
      }
    }
    if (physical && (away || guard.concurrent || guard.backgroundWindow)) {
      if (windowOnly.active || localOnly || a !== "click" || s.x == null)
        throw Error(needsFocus);
      background = true;
    }
    if (
      (driver.hypr && a === "open") ||
      ![...marks, "open", "record"].includes(a)
    )
      await check();
    status(doing(s));
    // Approval may move the pointer. Preserve the original destination for
    // model clicks that omitted a position. Explicit built-in commands keep
    // their existing behavior, including the local scroll shortcut.
    if (!localOnly && a.includes("click") && s.x == null) {
      const x = ((last.x - bounds.x) * 1000) / bounds.width,
        y = ((last.y - bounds.y) * 1000) / bounds.height;
      if (!(x >= 0 && y >= 0 && x < 1000 && y < 1000))
        throw Error("Pointer outside the shared display.");
      s = { ...s, x, y };
      steering = false;
    }
    // Bind each key step before review. An earlier click may legitimately
    // select a window, but approval must never transfer to another one.
    const target =
      a === "type" || a === "press"
        ? await keyboardTarget(signal, check)
        : null;
    // An AI's text there would open Windows Search.
    if (!localOnly && a === "type" && driver.passing?.(target))
      throw Error(needsFocus);
    // A redraw or wait after typing must not hand the next key to a new
    // X11 window. A click, launch or key can intentionally change focus.
    if (typedIn && target && target !== typedIn)
      throw Error("Paused · The target changed. Ask again.");
    if (a.includes("click") || a === "open" || a === "press") typedIn = null;
    // A wait or a workflow lookup can separate the launch from the first
    // input. Check the app again once that input has its own target.
    if (physical && atApp) {
      if (!atApp()) throw Error("Paused · The target changed. Ask again.");
      atApp = null;
    }
    const checkKeys = async () => {
      const changed = "Paused · The target changed. Ask again.";
      if (
        target &&
        process.platform !== "win32" &&
        (await keyboardTarget(signal, check, target)) !== target
      )
        throw Error(changed);
      await stays?.();
      // A focus lookup can itself await a helper. Check takeover again.
      await check();
      // The window can be away for a moment. A click meanwhile still counts.
      const both = async () => {
        await check();
        await stays?.();
      };
      if (
        process.platform === "win32" &&
        (await inFront(both, target)) !== target
      )
        throw Error(changed);
      await stays?.();
      checkCapture?.();
    };
    // It arrives while the target is checked, and before any question.
    const p =
      s.x != null && (a === "move" || pointerInput) && gridPoint(bounds, s);
    const shown = ownPointer && p ? showPointer(s, p, bounds) : null;
    const before = localOnly
      ? {}
      : await guard.before(s, check, {
          requireReview: !!resolveStep || asksFirst(s),
          background,
        });
    button = before.target?.control;
    if (token !== epoch) throw Error("Cancelled");
    if (windowOnly.active && a === "click" && !before.pressed)
      throw Error(unsupported);
    if (background && !before.pressed) throw Error(needsFocus);
    let arrived = false,
      still;
    // What the person does from here on isn't part of this step. `own` is what
    // Jarvis is about to add to the counts. A Mac counts its shortcuts too.
    let hand;
    const starts = (own = {}) => {
      hand = {
        ...guard.hands(),
        scroll:
          a === "scroll"
            ? {
                x: s.x ?? ((last.x - bounds.x) * 1000) / bounds.width,
                y: s.y ?? ((last.y - bounds.y) * 1000) / bounds.height,
                // The person's own, which can be in the pictures too.
                mouse: ownPointer
                  ? () => {
                      const at = pointer.cursor();
                      return {
                        x: ((at.x - bounds.x) * 1000) / bounds.width,
                        y: ((at.y - bounds.y) * 1000) / bounds.height,
                      };
                    }
                  : undefined,
              }
            : null,
        own,
        window: frontNow(),
        there: a === "open" && alreadyThere(s.text),
        // The next keys, if any. They must not go where the person just clicked.
        keys: steps
          .slice(index + 1)
          .find(({ action }) => action === "type" || action === "press"),
      };
    };
    const clicking = async (place) => {
      if (before.confirm) await before.confirm(place);
      signal.throwIfAborted();
      checkCapture?.();
      const double = a === "double_click" ? 2 : 1;
      // Windows tells that a button went down, not how often.
      starts({ clicks: mac ? double : 1 });
      await driver.click(place, a === "right_click" ? "right" : "left", double);
      hand.at = performance.now();
      // Look once, so the next press counts by itself.
      driver.clicks?.();
    };
    starts({ strokes: mac && a === "press" ? 1 : 0 });
    const stays = !localOnly && target ? guard.stays() : null;
    const verify = async () => {
      if (localOnly) return;
      if (token !== epoch) throw Error("Cancelled");
      if (a === "move") return guard.hover(s, before);
      const feedback = await guard.after(s, steps[index + 1], {
        arrived,
        handed: !!before.pressed,
        settle: true,
        hand,
        target: before.target,
        // Another window can get the keyboard while the page still moves. So it
        // can between a click and the text for it.
        checkTakeover:
          !ownPointer &&
          (a === "scroll" || (a.includes("click") && hand.keys && still))
            ? check
            : null,
        still,
      });
      if (feedback) result = [result, feedback].filter(Boolean).join(" ");
    };
    if (before.pressed) {
      returned = null;
      Object.assign(hand, before.hands);
      tapPointer();
      await delay(55);
      await verify();
      if (guard.unverified) break;
      continue;
    }
    if (marks.includes(a)) {
      if (config.draws === false)
        throw Error("Drawing on the screen is off in Settings.");
      mark(s);
      continue;
    }
    if (a === "copy_region") {
      if (visibility.park()) await delay(55);
      await check();
      const data = await media("crop", s);
      await check();
      const prefix = "data:image/png;base64,";
      if (!data.startsWith(prefix)) throw Error("Expected a PNG screenshot");
      const image = new Blob(
        [Buffer.from(data.slice(prefix.length), "base64")],
        {
          type: "image/png",
        },
      );
      await clipboard.write([new ClipboardItem({ "image/png": image })]);
      result = localOnly ? tr("Screenshot copied") : "Screenshot copied";
      continue;
    }
    if (a === "record") {
      ui("record", s.seconds);
      const data = await media("record", s.seconds);
      if (token !== epoch) return;
      const file = path.join(
        app.getPath("videos"),
        "Jarvis-" + Date.now() + ".webm",
      );
      await fs.promises.writeFile(file, Buffer.from(data));
      result = localOnly
        ? tr(mac ? "Saved to Movies" : "Saved to Videos")
        : "Saved " + path.basename(file);
      continue;
    }
    if (a === "minimize") {
      const window = await keyboardTarget(signal, check);
      const gone = async () => {
        for (let i = 0; i < 20; i++) {
          if (driver.minimized(window)) return true;
          await delay(50);
          signal.throwIfAborted();
        }
      };
      if (
        driver.passing?.(window) ||
        !driver.minimize(window) ||
        !(await gone())
      ) {
        logged(false);
        return handOver;
      }
      returned = null;
      continue;
    }
    if (a === "pause") {
      const paused = await pauseMedia((script) => installed.powershell(script));
      signal.throwIfAborted();
      if (!paused) {
        logged(false);
        return handOver;
      }
      continue;
    }
    if (a === "open") {
      if (!localOnly) await check();
      signal.throwIfAborted();
      if (localOnly) {
        await openLocal(s.text, signal, s);
        returned = null;
        continue;
      }
      const expected = await openProgram(
        resolveStep ? s.text : browserFor(s.text),
      );
      returned = null;
      if (expected) {
        atApp = () => programInFront(expected);
        hand.atApp = atApp;
      }
      await delay(220);
      if (
        split &&
        workScreen.automatic &&
        (await followedStep(a, { hand, atApp }))
      ) {
        if (relocated(index)) break;
        continue;
      }
      await verify();
      if (guard.unverified) break;
      continue;
    }
    if (a === "wait") {
      await delay(400);
      if (windowOnly.active) await check();
      continue;
    }
    if (mac && !trusted()) throw Error(needsAccess);
    if (a === "drag") {
      const ends = [
        gridPoint(bounds, s),
        gridPoint(bounds, { x: s.x2, y: s.y2 }),
      ];
      await showPointer(s, ends[0], bounds);
      if (!ownPointer) await pointerRests(check);
      // Both ends must still look as they did when the AI chose them.
      const now = await guard.read();
      const same = [s, { x: s.x2, y: s.y2 }].every((at) =>
        patchMatches(before.frame, now, { action: "click", x: at.x, y: at.y }),
      );
      if (!same) throw Error("Paused · The target changed. Ask again.");
      if (visibility.park()) await delay(35);
      await check();
      tapPointer();
      await pointer.drag(...ends, () => {
        signal.throwIfAborted();
        checkCapture?.();
        checkDisplay();
        if (token !== epoch) throw Error("Cancelled");
        if (driver.typing()) throw Error("Paused · You took control");
      });
      if (!ownPointer) watchPointer(await position());
      guard.moved();
      result =
        "Dragged it. Check the next image." +
        (index + 1 < steps.length ? " Remaining actions were skipped." : "");
      break;
    }
    if (ownPointer && (a === "move" || pointerInput)) {
      // Without a place, it means where the person is pointing.
      const at = p || (await check());
      if (p) last = p;
      await shown;
      await check();
      if (
        pointerInput &&
        visibility.park(windows ? screen.screenToDipPoint(at) : at)
      )
        await delay(35);
      if (a.includes("click") && !localOnly) {
        await guard.recheck(before, s);
        if (mac) {
          // Nothing comes forward while they are dragging.
          await pointer.free(before.verify ?? check);
          if (await bringForward(at, { signal, delay }))
            await guard.cameForward(before, s);
        }
      }
      const send = (place) => {
        checkCapture?.();
        checkDisplay();
        if (a === "scroll") return driver.scroll(s.dy);
        tapPointer();
        return clicking(place);
      };
      if (p && pointerInput) {
        await pointer.borrow(
          at,
          before.verify ?? check,
          send,
          windows && a === "scroll" ? wheelRest : undefined,
        );
        arrived = true;
      } else {
        await pointer.free(check);
        // A command at the pointer can outlive a screen check or a drag.
        // Check the click position and the pointer that receives the wheel.
        if (split && pointerInput) {
          checkPoint(at);
          checkPoint(pointer.cursor());
        }
        // Hovering only works while the real pointer stays there.
        if (pointerInput) await send(pointer.toScreen(at));
        else await driver.move(pointer.toScreen(at));
      }
    } else if (p) {
      steering = false;
      const start = await pointerRests(check);
      steering = true;
      const { frames } = paceOf(config);
      const verifyClick = a.includes("click") && !localOnly;
      if (pointerInput && visibility.park(p)) await delay(35);
      for (let i = 1; i <= frames; i++) {
        const next = {
          x: Math.round(start.x + ((p.x - start.x) * i) / frames),
          y: Math.round(start.y + ((p.y - start.y) * i) / frames),
        };
        // Finish a checked click in one move across the comparison area.
        // An intermediate hover can otherwise light up the button before
        // we compare it. Still catch replacements during the approach.
        const landing =
          verifyClick &&
          (i === frames ||
            (Math.abs(p.x - next.x) <= clickPatch.width / 2 &&
              Math.abs(p.y - next.y) <= clickPatch.height / 2));
        if (landing) await guard.recheck(before, s);
        await check();
        last = landing ? p : next;
        await driver.move(compositor ? last : screen.dipToScreenPoint(last));
        if (landing) break;
        if (frames > 1) await delay(12);
      }
      if (a.includes("click")) await delay(15);
      if (a.includes("click")) await check();
    }
    if (!ownPointer && pointerInput) {
      if (!p && visibility.park(last)) {
        await delay(35);
        await check();
      }
      if (a.includes("click")) {
        if (!p && !localOnly) {
          await guard.recheck(before, s);
          await check();
        }
        await clicking(last);
        // Without a hand on the mouse meanwhile, that's where the click went.
        // Then typing can follow into a box that was selected already.
        const clicked = performance.now();
        const there = await position();
        parked = there;
        arrived = !tookMouse(last, there);
        still = async () => {
          if (driver.x11 && (await unusedSince(clicked, signal))) return true;
          const place = await position();
          sawPointer(place);
          if (mouseMoved >= clicked) return false;
          // GNOME tells when somebody else presses a key, and that ends the
          // request. Hyprland doesn't tell. On X11, only the mouse can have moved
          // a little, or it was something else.
          if (driver.gnome) return true;
          return driver.x11 && samePlace(place, there) ? "used" : null;
        };
      }
      if (a === "scroll") {
        await check();
        await driver.scroll(s.dy);
      }
      // It arrived. Where the mouse goes now makes no difference to it.
      steering = false;
      watchPointer(last);
    }
    if (a === "press") {
      await checkKeys();
      // Otherwise our global stop shortcut intercepts Escape before it
      // reaches the active app (e.g. leaving a text box in Excalidraw).
      const sendEscape =
        s.text.trim().toLowerCase() === "escape" &&
        globalShortcut.isRegistered("Escape");
      if (sendEscape) globalShortcut.unregister("Escape");
      try {
        await driver.press(s.text, signal, target);
        // A text expander or a keyboard remapper looks at each key first and
        // passes it on a moment later. Until then, our shortcut would catch it
        // and end this request.
        if (sendEscape) await delay(150);
      } finally {
        if (sendEscape && token === epoch && (busy || voice)) watchEscape();
      }
    }
    if (a === "type" && driver.gnome && !(await driver.typable(s.text)))
      // Terminals paste from the selection, other apps from the clipboard.
      await paste(s.text, {
        places: [clipboard, clipboard.selection],
        ClipboardItem,
        signal,
        beforeSend: async () => {
          await delay(60);
          await checkKeys();
        },
        send: async () => {
          await driver.paste();
          await delay(250);
        },
      });
    else if (a === "type" && process.platform === "win32")
      await typeWindowsText(
        s.text,
        driver,
        async () => {
          await check();
          await stays?.();
          checkCapture?.();
        },
        (ms) => {
          if (!localOnly && token === epoch) live?.typingPause?.(ms);
          return delay(ms);
        },
        target,
      );
    else if (a === "type" && linux && driver.keyboardTarget) {
      // These desktops deliver each key to the current window. Never
      // queue the rest of the text while a focus change could redirect it.
      const gap = 12;
      await checkKeys();
      await typeLiterally(driver, delay, async () => {
        await driver.letters?.(s.text);
        for (const character of s.text) {
          const start = performance.now();
          await checkKeys();
          signal.throwIfAborted();
          await driver.type(character, signal, target, check);
          if (!localOnly && token === epoch)
            live?.typingPause?.(performance.now() - start + gap);
          await delay(gap);
        }
      });
      // A switch during the last key must stop even a single-character step.
      await checkKeys();
      typedIn = target;
    } else if (a === "type") {
      for (const chunk of windowOnly.active
        ? scopedText(s.text, mac)
        : mac
          ? macText(s.text)
          : driver.gnome
            ? s.text.match(/.{1,60}/gsu)
            : [s.text]) {
        await checkKeys();
        await driver.type(chunk, signal);
        await delay(mac ? macRest(chunk) : 12);
      }
    }
    // A click or key can change focus. A wait, a move or a mark can't
    // authorize a different window to receive the next step.
    if (a.includes("click") || a === "press") returned = null;
    if (a === "type") {
      guard.wrote(s.text);
      // On X11, Jarvis's own keys count as use too.
      hand.at = performance.now();
    }
    if (!localOnly) await delay(paceOf(config).rest);
    await verify();
    if (
      split &&
      workScreen.automatic &&
      !localOnly &&
      !background &&
      !guard.concurrent &&
      (a.includes("click") || a === "press") &&
      (await followedStep(a, { hand })) &&
      relocated(index)
    )
      break;
    if (guard.unverified) break;
  }
  return result;
}
// The model ChatGPT picked when nobody chose one.
let chosen = "";
function configured() {
  return Boolean(config.provider || availableKey(config, providerEnv));
}
// Whether the private AI needs long for a picture on this computer. It stays
// true when the connection closes and opens again.
const privatePace = { slow: false };
// What speaks to each service.
const clientOf = (mode) =>
  ({
    chatgpt: Subscription,
    openai: OpenAI,
    google: Google,
    api: Live,
    gemini: Gemini,
    routerlive: Gemini,
    here: LocalVision,
    ollama: LocalVision,
    studio: LocalVision,
    minicpm: MiniCPM,
    openrouter: config.routerAudio ? OpenRouter : OpenRouterText,
    trustedrouter: TrustedRouter,
    vercel: Vercel,
    anthropic: Anthropic,
    deepseek: DeepSeek,
    custom: CustomGateway,
  })[mode];
function connect(Other) {
  if (waylandOnly) throw Error(tr(localOnlyMessage));
  if (!Other && !configured())
    throw Error(
      tr(
        "Choose a connection in Settings and save before sharing your screen.",
      ),
    );
  clearTimeout(idleTimer);
  if (live) return live;
  const mode = provider();
  const key = apiKey();
  if (!Other && slots[mode] && mode !== "custom" && !key)
    throw Error("Check your " + serviceName(mode) + " API key.");
  const Client = Other || clientOf(mode);
  let settled;
  // Only when a request is on its way. While somebody is still talking, the
  // bar stays, with Stop in reach.
  function prepare() {
    if (!reviewing() && visibility.park()) {
      presence?.setToolTip(voice ? listeningTip() : tr("Jarvis · Working"));
      // A button's name shows below it, in a window of its own. Hyprland fades
      // that out for 0.15 seconds after the bar is gone.
      const named =
        driver.hypr && contains(bar.getBounds(), screen.getCursorScreenPoint());
      // Windows still sends pictures with the bar for a moment. Jarvis would
      // take it for a change on the screen and not send the step.
      settled = delay(named ? 200 : windows ? pictureLag : 55);
      // By then the system has let go of the bar.
      redraw?.soon(30);
    }
  }
  // The image stays bound to its original target while the bar is visible.
  // A click on the bar, even if focus later moves away, stops this request.
  function showStop() {
    if (!visibility?.parked || reviewing()) return;
    const token = epoch;
    const version = barFocusVersion;
    visibility.restore();
    const { handoff } = visibility;
    return async () => {
      // The bar can have the keyboard for a moment until Hyprland returns it.
      const returned = !handoff || (await handoff.promise);
      const check = () => {
        if (token !== epoch || bar.isDestroyed() || reviewing())
          throw Error("Cancelled");
        if (!returned || bar.isFocused() || version !== barFocusVersion)
          throw Error("Paused · You took control");
      };
      check();
      prepare();
      await settled;
      check();
    };
  }
  // The AI can answer before its last click shows. Hide the bar as for any other
  // picture, and look again.
  async function lookLate(token) {
    await hideThinkingBar();
    if (token !== epoch || reviewing()) return;
    prepare();
    await settled;
    if (token === epoch) await guard.late();
  }
  function offerStop(token) {
    if (token !== epoch || !visibility?.parked) return;
    clearTimeout(thinkingTimer);
    thinkingTimer = setTimeout(() => {
      if (token === epoch && !reviewing() && executing !== token)
        beforeNextStep = showStop();
    }, 600);
  }
  // Read again for each request, because the app in front can be another one.
  const wishes = () =>
    [
      languageInstructions(config.language),
      config.preferences,
      rules[workMode(config.mode)],
      config.memory !== false && memory?.context(frontApp()),
      config.browser && ownBrowserHint(config.browser.name),
      windowOnly.active &&
        "Only the selected window is shared. Use single native buttons at their centers, plain text or navigation keys. Use Page Up and Page Down to scroll. No global shortcuts, pointer gestures, app launches, clipboard or recording.",
    ]
      .filter(Boolean)
      .join("\n");
  const client = new Client(key, {
    prepare,
    tr: trace,
    provider: mode,
    model: modelSettings(config, providerEnv)[mode],
    ...(mode === "custom" ? { baseUrl: config.customBaseUrl } : {}),
    ...(mode === "here"
      ? {
          server: () => onDevice.start(),
          restart: (url) => onDevice.server.restart(url),
          pace: privatePace,
          smaller: (frame) =>
            jpeg(nativeImage.createFromDataURL(frame), 78, 1024),
        }
      : {}),
    speed: config.speed,
    selected: (model, models) => {
      chosen = model;
      heardBy(models);
      refreshSettings();
    },
    audioEnabled: !!config.routerAudio,
    thinking: config.routerThinking,
    localVoice: mode === "chatgpt" && !!config.localVoice,
    language: languageCode(config.language),
    preferences: wishes(),
    cancel,
    working: () => busy,
    shortcuts,
    // Only current, final local transcripts reach this hook. Consume Stop
    // before remembering a request, running a workflow or taking a picture.
    heard: closeEars,
    shown() {
      const text = showed;
      showed = "";
      return text && text + "\n" + tr(notes[workMode(config.mode)]);
    },
    // Every step worked, as far as anybody can tell without another picture.
    settled: () =>
      !["uncertain", "doubtful", "unfinished", "skipped", "lost"].some(
        (doubt) => guard[doubt],
      ) && !guard.unverifiedLaunch,
    workflow: (text) => {
      if (spokenStop(text)) {
        stop();
        return tr("Stopped");
      }
      if (learningCommand(text)) {
        request = null;
        return tr("Type workflow learning commands in the bar.");
      }
      if (desktopCommand(text)) {
        request = undefined;
        return tr("Type computer commands in the bar.");
      }
      if (browserCommand(text)) {
        request = undefined;
        return tr("Type browser commands in the bar.");
      }
      const kept = toMemory(text);
      if (kept != null) {
        request = undefined;
        return kept || tr("Done");
      }
      // “Then open it in Edge.” run() ends this turn and starts the next one.
      const last = resumes(text);
      if (last) return takeOffer(last);
      rememberRequest(text);
      acted = false;
      if (!isWorkflow(text)) return undefined;
      return inPlace(() => runWorkflow(text, true));
    },
    controlRefs: namesShared(),
    // A longer list of actions confuses the small AIs that run here.
    draws: config.draws !== false && !localServices.includes(mode),
    observe: (frame, share = true) =>
      guard.observe(frame, share && namesShared() && !vaultInUse()),
    bind: (frame) =>
      bindScreen(frame, {
        display: left.pictures.includes(frame) ? left.display : shared(),
        guard,
        act,
        shared,
        reviewing,
        reviewCount,
        media,
        patchMatches,
      }),
    zoom: async (box, _frame, bound) => {
      const token = epoch;
      const hiding = hideThinkingBar();
      if (hiding) await hiding;
      if (token !== epoch || reviewing()) throw Error("Cancelled");
      const shot = await bound.zoom(box);
      offerStop(token);
      return shot;
    },
    point: (text) => inPlace(() => guard.point(text, config.language)),
    partial: (text) => ui("partial", text),
    numbers: (text) => {
      const command = numberCommand(text, numbers.active, config.language);
      if (command !== undefined) return navigate(command);
      numbers.clear();
    },
    act: async (steps, localOnly) => {
      if (!localOnly) return act(steps);
      const token = epoch;
      await followScreen({ pointer: atPointer(steps) });
      if (token !== epoch) throw Error("Cancelled");
      // A whole sentence that Jarvis knows says all there is to ask about.
      if (steps.every((step) => step.whole || !needsReview(step)))
        return act(steps, true);
      // A sensitive spoken command goes straight to the desktop checks,
      // without a model frame to move the bar out of the review picture.
      prepare();
      await settled;
      if (token !== epoch) throw Error("Cancelled");
      return act(steps);
    },
    spends: () => history?.spends(),
    noted(note) {
      const line = typeof note === "string" && clean(note);
      if (line && request)
        request.notes = [...(request.notes ?? []), line].slice(-10);
    },
    // Whether these words came up with the last steps. Then nobody has to ask
    // the AI for that.
    appeared: async (words) => {
      const token = epoch;
      if (typeof words !== "string" || !words.trim()) return false;
      const [before] = pictures;
      const now = await client.frame();
      if (!now || token !== epoch) return false;
      const signal = reading();
      return (
        (await onScreen(words, reader(now, signal))) &&
        !(await pictured(words, reader(before, signal).read)) &&
        !signal.aborted
      );
    },
    done: (message, proof) => {
      waiting = false;
      if (message.startsWith("Paused · ")) return stop(message);
      // It ended without a word although a step is still missing.
      if (guard.unfinished && /^done[.!]?$/i.test(message))
        return stop("Paused · The target changed. Ask again.");
      // After doing something, a few words are enough. An answer stays open.
      const end = async () => {
        const short =
          acted && message.length <= 48 && !/[\n?]|^Paused\b/.test(message);
        if (!proof || lesson || ranHere(request))
          return finish(tr(message), short ? "done" : "reply");
        if (/[?？]\s*$/.test(message))
          return finish(tr(message), "reply", "asked");
        const token = epoch;
        const { seen } = proof;
        const found =
          proof.checked || (await onScreen(seen, reader(pictures[0])));
        if (token !== epoch) return;
        if (found && short) return finish(tr(message), "done");
        const shown = found
          ? tr("On your screen: “{words}”", { words: seen })
          : seen
            ? tr("Your AI read “{words}” on the screen. Please check.", {
                words: seen,
              })
            : tr("Not confirmed: nothing on the screen shows that it’s done.");
        finish(
          tr(message) + "\n\n" + shown,
          "reply",
          found ? undefined : "unconfirmed",
        );
      };
      // A workflow stopped at the step it couldn't confirm. That stays so.
      if (!guard.uncertain || lesson || ranHere(request)) return end();
      const token = epoch;
      return lookLate(token)
        .catch(() => {})
        .then(() => token === epoch && end());
    },
    // A door or a cough isn't a request that went wrong.
    missed(brief) {
      finish(brief ? "" : tr("Didn’t catch that. Try again?"), "missed");
      // A cough doesn't leave the microphone open for the rest of the meeting.
      if (voice) awaitWords();
    },
    preview: () => visibility?.restore(),
    // Local models already request Stop immediately.
    showStop: () => {
      // Inspecting the picture may have taken long enough to show it already.
      // Keep the original focus check, including any click since then.
      const hide = beforeNextStep;
      clearThinkingBar();
      return hide ?? showStop();
    },
    error: (message) => {
      if (waiting || voice) return stop(message);
      // Nothing was asked of it. An answer stays, and the next request
      // connects again.
      if (live === client) live = null;
    },
    status: (text) => {
      // Somebody says something new in a live conversation. There are no words
      // to keep, and what was typed before must not stand in for them.
      if (request && hearsDirectly() && (text === "Listening…" || !busy))
        request = undefined;
      if (text === "Listening…") {
        // New speech interrupts the previous task before it can finish and
        // return the bar. Restore it without taking the keyboard back.
        handBack();
        visibility?.restore();
        hearing = true;
      }
      busy = waiting = true;
      ui("busy", true);
      watchEscape();
      progress(text);
    },
    displayVersion: () => displayVersion,
    frame: async (background = false, working = false) => {
      const token = epoch;
      // A live conversation follows the person too, but only between requests.
      if (background !== true) await followScreen();
      else if (!working && idleDisplay()) await followScreen({ idle: true });
      if (token !== epoch || reviewing()) return "";
      const version = displayVersion;
      if (background !== true)
        history?.uses(
          localServices.includes(mode)
            ? "here"
            : !(client instanceof ChatCompletions) && "uncounted",
        );
      // Keep the sharing indicator and Stop button visible between commands.
      if (background !== true) {
        const hiding = hideThinkingBar();
        if (hiding) await hiding;
        if (token !== epoch || reviewing()) return "";
        prepare();
      }
      await settled;
      if (background !== true) {
        await voiceHandoff;
        await rested();
      }
      if (token !== epoch || reviewing()) return "";
      const count = reviewCount();
      countInput();
      // Only a continuous Live session has idle samples before a request.
      let phase;
      if (
        windows &&
        background === true &&
        liveModels[mode] &&
        !windowOnly.active
      )
        phase = working ? "request" : "listening";
      // A picture from a moment ago comes with the counts from back then.
      const { frame, hands } = (!windowOnly.active &&
        background !== true &&
        guard.takeFrame()) || {
        hands: guard.hands(),
        frame: await looking(media("frame", phase)),
      };
      if (version !== displayVersion) return "";
      if (token === epoch && (background !== true || working))
        guard.saw(frame, hands);
      if (token !== epoch || count !== reviewCount() || reviewing()) return "";
      if (background !== true) offerStop(token);
      pictures = [frame, ...pictures].slice(0, 2);
      return frame;
    },
    arm,
  });
  Object.defineProperty(client, "preferences", { get: wishes });
  return (live = client);
}
ipcMain.handle("settings", (event) => {
  if (ours(event)) return settings();
});
const links = {
  openai: "https://platform.openai.com/api-keys",
  google: "https://aistudio.google.com/apikey",
  anthropic: "https://platform.claude.com/settings/keys",
  openrouter: "https://openrouter.ai/settings/keys",
  vercel:
    "https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys&title=AI+Gateway+API+Keys",
  deepseek: "https://platform.deepseek.com/api_keys",
  trustedrouter: "https://trustedrouter.com/console/api-keys",
  voiceGuide:
    "https://github.com/saadkamal/opensky/blob/main/docs/local.md#add-voice-with-whisper",
};
handle("getKey", (id) => {
  if (Object.hasOwn(links, id)) return shell.openExternal(links[id]);
});
ipcMain.on("resize", (event, width, height) => {
  if (
    !bar ||
    bar.isDestroyed() ||
    event.sender !== bar.webContents ||
    !Number.isFinite(width) ||
    !Number.isFinite(height)
  )
    return;
  position({ width, height });
});
ipcMain.on("stop", (event, reason) => {
  if (setup?.trial)
    return setup.failedTrial(microphoneOff() ? "microphone" : "");
  if (event.sender === bar?.webContents && reason === "said") return hush();
  if (event.sender === bar?.webContents && reason === "microphone")
    return stop("Voice stopped. Check your microphone and try again.");
  stop();
});
// Reads one text aloud with OpenAI's voice, for the window that asked. Without a
// text it only ends the one before.
let cloudTurn;
function openAiKey() {
  try {
    return readKey("openai", config, safeStorage, providerEnv);
  } catch {
    return "";
  }
}
setupHandler("cloudVoice", async (event, id, text, voice, speed) => {
  if (!ours(event)) throw Error("Unknown window.");
  cloudTurn?.abort();
  if (typeof text !== "string" || !text) return;
  const key = openAiKey();
  if (!key || !config.cloudVoice) throw Error("No OpenAI voice.");
  const { signal } = (cloudTurn = new AbortController());
  for await (const part of cloudSpeech(text, {
    key,
    voice,
    speed: [0.8, 1, 1.25].includes(speed) ? speed : 1,
    signal,
  })) {
    if (signal.aborted || event.sender.isDestroyed()) return;
    event.sender.send("speech", id, part);
  }
});
// Escape also ends an answer that is being read aloud after the work is done.
ipcMain.on("spoken", (event, on) => {
  if (event.sender !== bar?.webContents) return;
  if (on === true) watchEscape();
  else if (!busy && !voice && !numbers.active)
    globalShortcut.unregister("Escape");
});
ipcMain.on("quit", (event) => {
  if (event.sender === bar?.webContents) app.quit();
});
ipcMain.on("hide", () => {
  stop();
  if (!bar.isDestroyed()) hideBar();
});
ipcMain.on("audio", (_, bytes) => {
  if (setup?.trial) return setup.audio(bytes);
  if (!voice) return;
  // While a question is open, nothing said reaches the AI.
  if (reviewing()) return answer?.audio(bytes);
  // One press is one request. While its words are being read, other people in
  // the room must not cut it short or add another one.
  if (busy && !hearing && !staysOn()) return;
  live?.audio(bytes);
});
ipcMain.handle("voice", async (event, automatic = false, trialId) => {
  if (event.sender !== bar?.webContents) return;
  // A delayed trial request must never open a regular voice session.
  if (trialId !== undefined && (!setup?.trial || trialId !== setup.trialId))
    return;
  // Trying the voice in setup uses the same microphone, and nothing else.
  if (setup?.trial) {
    if (mac) {
      const { trial } = setup;
      const allowed = await requestMicrophone(systemPreferences, null).then(
        () => true,
        () => false,
      );
      if (setup.trial !== trial) return;
      if (!allowed) return setup.failedTrial("microphone");
    }
    return { capture: false, rate: 16000 };
  }
  const requested = epoch;
  try {
    return await startListening(requested, automatic === true);
  } catch (error) {
    if (requested === epoch) stop(error.message);
  }
});
async function startListening(requested, automatic) {
  if (windowOnly.active) {
    if (!automatic)
      end("note", tr("Type your request while One window only is on."));
    return;
  }
  if (lesson) return;
  if (waylandOnly) throw Error(localOnlyMessage);
  if (config.voice === false) return;
  if (!configured()) {
    setup.open("ai");
    return;
  }
  if (!agreed()) {
    setup.open("share");
    return;
  }
  if (!hearsDirectly() && !whisperLanguage(config.language))
    throw Error(
      "Jarvis can’t turn this language into text on this computer yet. Type instead, or choose another language.",
    );
  if (mac)
    await requestMicrophone(systemPreferences, null).catch((error) => {
      // Opening at login shouldn't greet anyone with a problem.
      if (automatic) return Promise.reject(Error("Cancelled"));
      throw error;
    });
  // Don't wait for the speech program first, only to be refused.
  if (windows && microphoneOff()) {
    if (automatic) return;
    throw Error("Voice stopped. Check your microphone and try again.");
  }
  if (requested !== epoch) return;
  request = undefined;
  driver.beginInput?.();
  guard.access.warm?.();
  waiting = true;
  const client = connect();
  if (requested !== epoch) return;
  if (!client.speech?.recognize) numbers.clear();
  if (client.voiceReady) {
    watchEscape();
    busy = true;
    ui("busy", true);
    status(
      hearsDirectly()
        ? tr("Connecting to {service}", { service: serviceName(provider()) })
        : tr("Starting voice…"),
    );
    try {
      await client.voiceReady();
    } catch (error) {
      if (requested !== epoch) return;
      // The voice handler reports other failures only while this request is
      // current. Stopping here would make the failure look like a cancellation.
      if (!(error instanceof WhisperUnavailable)) throw error;
      stop();
      end("notice", {
        title: tr("Voice couldn’t start"),
        text: tr(error.text, { url: endpoint("whisper") }),
        left: { label: tr("Type instead"), act: "dismiss" },
        right: { label: tr("Try again"), act: "listen" },
      });
      return;
    }
    // A newer request may be running by now.
    if (requested !== epoch) return;
    busy = false;
  }
  const target = origin();
  holding = automatic && !linux && !hearsDirectly() && bar.isFocused();
  const version = barFocusVersion;
  let released = true;
  try {
    if (!holding && (await release())?.forced)
      released = await voiceReleased(target, version, requested);
  } catch (e) {
    // Stop closes the GNOME session that release() was waiting for.
    if (requested === epoch) throw e;
  }
  if (requested !== epoch) return;
  // Windows wouldn't let go of the bar at first. Make sure that the window
  // people came from has the keyboard. A later refocus still interrupts.
  if (!released) {
    stop("Paused · Click the window you want to use, then try again.");
    return;
  }
  voice = true;
  awaitWords();
  ui("busy", false);
  presence?.setToolTip(listeningTip());
  watchEscape();
  return { capture: !compositor, rate: client.rate || 24000 };
}
// Prepare the local CLI during typing. No microphone, frames or prompt are sent.
ipcMain.on("warm", () => {
  if (lesson || waylandOnly) return;
  // Stop ended the reader that tells where keys go. Starting it reads nothing.
  guard.access.warm?.();
  if (
    !configured() ||
    !agreed() ||
    provider() !== "chatgpt" ||
    live ||
    busy ||
    voice
  )
    return;
  try {
    const candidate = connect();
    idleTimer = setTimeout(() => {
      if (live === candidate) {
        candidate.close();
        live = null;
      }
    }, 90000);
  } catch {
    // Reported when they send the request.
  }
});
function runWorkflow(input, voice, failed) {
  shortcuts.reset();
  numbers.clear();
  return workflow(input, {
    directory: app.getPath("userData"),
    tr,
    voice,
    guard,
    run: (steps, resolveStep) => {
      // The bar can retain focus on Windows when no other window is open.
      // Pure labels use the same validated path as a direct overlay command.
      // Even one non-label step requires takeover checks from the start.
      if (steps.every((step) => step.action === "label")) return act(steps);
      return runBatch(steps, false, resolveStep);
    },
  })
    .then((said) => {
      const mode = workMode(config.mode);
      return works(mode) ? said : tr(notes[mode]);
    })
    .catch((error) => {
      failed?.();
      return error.message;
    });
}
// Only direct bar submissions can run these commands. Never fall through
// to model requests, numbered controls or the normal desktop driver.
async function waylandCommand(event, input) {
  if (!bar?.isFocused() || event.sender !== bar.webContents) return;
  const step = shortcuts.match(input, config.language);
  if (!["scroll", "copy_region", "open", "label"].includes(step?.action))
    return end("note", tr(localOnlyMessage));
  cancel();
  const token = epoch;
  busy = true;
  ui("busy", true);
  try {
    validate([step]);
    if (step.action === "open" || step.action === "label") {
      bar.hide();
      if (step.action === "open")
        await openLocal(step.text, guard.signal, step);
      else mark(step);
    } else {
      if (previous?.error) throw previous.error;
      if (!previous) throw Error("Focus a window before opening Jarvis.");
      await wayland.send(step, previous, guard.signal, () => {
        if (!bar.isFocused() || !previous)
          throw Error("Paused · The target changed. Ask again.");
        bar.hide();
      });
    }
    if (token !== epoch) return;
    shortcuts.completed(step);
    finish(tr(step.action === "copy_region" ? "Screenshot copied" : "Done"));
  } catch (e) {
    if (token === epoch) stop(e.message);
  }
}
// Wait until the keys that started this are up and a window has the keyboard.
// Windows can name none for a moment, or the taskbar, but another one, or
// anything else the person presses, is a takeover. `window` is the one that was
// given the keyboard. Without it, the first one that shows up has to stay.
async function waitKeys(lifted, { signal, window, releasing, ...options }) {
  const origin = screen.getCursorScreenPoint();
  // A forced Windows handoff may be acknowledged by the OS before Electron
  // reports the blur. Nothing can run until both agree. A new focus event
  // always wins, even if it comes between samples.
  let waitingForBlur = releasing !== undefined;
  const interrupted = () => {
    if (bar?.isDestroyed()) return true;
    const focused = bar?.isFocused();
    if (!focused) waitingForBlur = false;
    let now = driver.active();
    if (now && now !== window && driver.passing?.(now)) now = null;
    window ||= now;
    return (
      (focused && !waitingForBlur) ||
      (releasing !== undefined && releasing !== barFocusVersion) ||
      (!!now && now !== window) ||
      tookMouse(origin, screen.getCursorScreenPoint())
    );
  };
  await lifted({
    ...options,
    signal,
    interrupted,
    ready: () => !waitingForBlur,
  });
  const now = await inFront(() => {
    signal.throwIfAborted();
    if (interrupted() || driver.typing() || driver.pressing())
      throw Error("Paused · You took control");
  }, window);
  if (!now || (window && now !== window))
    throw Error("Paused · The target changed. Ask again.");
}
// These commands are typed directly into the bar. They never enter the
// model conversation, workflow files, or the bar's retry path.
async function runBrowser(command) {
  if (reviewing()) return;
  request = undefined;
  stop();
  const { signal } = guard;
  const token = epoch;
  busy = true;
  ui("busy", true);
  watchEscape();
  countInput();
  let hands = guard.hands();
  const check = () => {
    signal.throwIfAborted();
    const now = guard.hands();
    return (
      token === epoch &&
      hands.clicks === now.clicks &&
      hands.strokes === now.strokes
    );
  };
  try {
    if (command.action === "invalid")
      return finish(tr(browserMessage("refused")), "reply");
    const mode = workMode(config.mode);
    if (!works(mode) && command.action !== "close")
      return finish(tr(notes[mode]), "note");
    if (command.action === "open") await browser.open(command.url, { signal });
    else if (command.action === "close") browser.close();
    else
      await browser.perform(command, {
        signal,
        check,
        approve: async (control) => {
          const globalKeys = driver.approvalKeys
            ? await driver.approvalKeys(signal).catch(() => false)
            : !driver.gnome;
          if (!check()) return false;
          const accepted = await approve(browserProposal(control), tr, {
            locale,
            display: primary(),
            anchor: layout.anchor(),
            globalKeys,
            seconds: config.countdown || 10,
            onStop: () => stop(),
            onVisible: (visible) => {
              ui("review", visible);
              visibility.review(visible);
            },
          });
          // The answer belongs to this review. Any click or key after it
          // invalidates the approval before dispatch in the isolated page.
          hands = guard.hands();
          return accepted === true && !signal.aborted;
        },
      });
    if (token === epoch && !signal.aborted) finish(tr("Done"));
  } catch (error) {
    if (token !== epoch || signal.aborted) return;
    finish(
      tr(browserMessage(error?.code)),
      error?.code === "cancelled" ? "note" : "reply",
    );
  }
}
// Learning is scoped to explicit typed tasks. Stop, a failed task and
// inactivity all discard the current lesson, including its retry request.
let lesson, lessonTimer;
let editorSequence = 0;
function forgetLesson() {
  if (!lesson) return;
  clearTimeout(lessonTimer);
  lesson = undefined;
  request = null;
  ui("lesson", null);
}
function showProgress() {
  ui("lesson", { count: lesson.lines.length });
  clearTimeout(lessonTimer);
  lessonTimer = setTimeout(
    () => {
      if (busy) return;
      forgetLesson();
      end("note", tr("Workflow draft discarded."));
    },
    5 * 60 * 1000,
  );
  lessonTimer.unref?.();
}
async function saveLesson(input, current) {
  current.saving = true;
  try {
    const saved = await workflow(input, {
      directory: app.getPath("userData"),
      tr,
      draft: true,
    });
    if (current !== lesson) return;
    forgetLesson();
    end("done", saved);
  } catch (error) {
    if (current !== lesson) return;
    current.saving = false;
    end(
      "reply",
      error.message === "This workflow already exists."
        ? tr(
            "That name is taken. Change it or press Escape to discard the draft.",
          )
        : error.code
          ? tr(
              "Couldn’t save the workflow. Check that Jarvis can write to its data folder.",
            )
          : tr(
              "Check the name and steps. Use {{text}} for typing. Escape discards the draft.",
            ),
    );
  }
}
function manageLearning(input, editor) {
  // An edit in flight during Stop must never become a new task or a
  // submission for another draft, even if the entire prefix was deleted.
  if (editor !== lesson?.editor || lesson?.saving) return true;
  const command = learningCommand(input);
  if (!command && !lesson) return false;
  if (command?.action === "cancel") {
    request = null;
    stop();
    end("note", tr("Workflow draft discarded."));
    return true;
  }
  if (busy || reviewing()) return true;
  if (lesson?.editor) return saveLesson(input, lesson);
  if (!command && !isWorkflow(input)) return false;
  request = null;
  if (windowOnly.active && command?.action === "learn") {
    end("note", tr("Workflow learning is unavailable in One window only."));
    return true;
  }
  if (!lesson && command?.action === "learn") {
    stop();
    lesson = new WorkflowLesson(command.name);
    showProgress();
    const help = tr(
      "Type commands, then “review workflow”. Text and clicks become placeholders. Escape discards the draft.",
    );
    end(
      "reply",
      configured()
        ? help +
            "\n" +
            tr("Other requests can share your screen with {service}.", {
              service: tr(serviceName(provider())),
            })
        : help,
    );
  } else if (lesson && command?.action === "review") {
    const draft = lesson.draft();
    if (!draft) {
      end("reply", tr("Try a command like “scroll down” first."));
      return true;
    }
    const list = lesson.lines.map((line) => "- " + line).join("\n");
    stop();
    lesson = { editor: ++editorSequence };
    end(
      "reply",
      tr("Edit the command above. Enter saves it. Escape discards it.") +
        "\n" +
        list,
    );
    ui("lesson", { draft, editor: lesson.editor });
  } else {
    end(
      "reply",
      lesson
        ? tr("Type “review workflow” or “cancel workflow” first.")
        : tr("Type “learn workflow” followed by a short name."),
    );
  }
  return true;
}
async function computerCommand(task) {
  if (reviewing()) return;
  const intended = candidate;
  stop();
  request = undefined;
  if (task === "check") return ui("open", "access");
  if (task !== "window")
    return end("note", tr("Type “use this window” or “check my computer”."));
  if (!windowOnly.active)
    return end("note", tr("Turn on One window only in Settings → More."));
  if (!intended || !windowSupported) return end("note", tr(lostWindow));
  const token = epoch;
  busy = true;
  watchEscape();
  ui("busy", true);
  try {
    await release();
    await rested();
    if (token !== epoch) return;
    if (vaultInUse()) throw Error(lostWindow);
    await windowOnly.select(intended);
    if (token === epoch) finish(tr("Using this window only."), "note");
  } catch {
    if (token === epoch) {
      stop();
      end("note", tr(lostWindow));
    }
  }
}
ipcMain.on("command", (event, input, editor) => {
  if (!fromBar(event) || typeof input !== "string") return;
  if (!input.trim()) return;
  if (waylandOnly) return waylandCommand(event, input);
  const handled = manageLearning(input, editor);
  if (handled) return handled;
  if (memory && memoryCommand(input))
    // The bar has the keyboard now. The app it's about is the one behind it.
    return release()
      .then(() => toMemory(input))
      .then((kept) => kept && end("note", kept));
  const task = desktopCommand(input);
  if (task) return computerCommand(task);
  const last = resumes(input);
  if (last) return takeOffer(last);
  const command = browserCommand(input);
  if (command) {
    if (windowOnly.active && command.action !== "close") {
      request = undefined;
      return end("note", tr(unsupported));
    }
    return runBrowser(command);
  }
  // One request can be a list of tasks. A new request ends the old list.
  const list = tasksIn(input);
  if (list.tasks[0] !== input.trim()) {
    if (list.tasks.length) return runList(list);
    return end("note", tr("Everything on that list is already done."));
  }
  queue = [];
  rememberRequest(input);
  return run(input, request.number);
});
// The same request goes on. It knows what was done, so it doesn't do it twice.
function goOn(more = "") {
  const { text, number, at } = request;
  tracker.begin(text);
  if (at) history?.resume(at);
  return run(
    "Carry on with this request. Part of it may already be done, so look at the screen first: " +
      text +
      soFar() +
      (more && "\n" + more),
    number,
  );
}
// Buttons in the bar only name a step. They never carry a request or approve.
let confirmUpdate;
let updateSequence = 0;
ipcMain.on("next", (event, act, updateRequest) => {
  if (event.sender !== bar?.webContents || typeof act !== "string") return;
  if (act === "update" || act === "dismiss") {
    if (updateRequest !== updateSequence) return;
    const answer = confirmUpdate;
    confirmUpdate = null;
    return answer?.(act === "update");
  }
  if (waylandOnly) return;
  if (act === "asks:seen") return write({ ...config, asksLess: true });
  if (act === "update:later") return updates.later();
  if (act === "update:page") return updates.page();
  if (act === "practice" || act === "practice:last") {
    if (
      event.senderFrame === bar.webContents.mainFrame &&
      bar.isFocused() &&
      !busy &&
      !voice &&
      !reviewing()
    )
      setup.focusCoach(act === "practice:last");
    return;
  }
  if (act.startsWith("setup:")) return openSetup(act.slice(6));
  if (act === "listen") return ui("listen");
  if (act === "offer") {
    const last = resumes("yes");
    return last ? takeOffer(last) : undefined;
  }
  if (act !== "retry" && act !== "carry") return;
  // A stale retry for a local lesson must not reopen the microphone.
  if (lesson || request === null) return;
  // A live conversation has no words to repeat.
  if (!request) return ui("listen");
  const { text, number } = request;
  if (request.inspect) {
    // Look again is a read-only turn. Never replay a workflow or numbered
    // choice, even if the request was originally routed locally.
    if (
      number !== undefined ||
      isWorkflow(text) ||
      browserCommand(text) ||
      desktopCommand(text) ||
      shortcuts.match(text, config.language)
    )
      return;
    request.readOnly = true;
    return run(
      "Check the visible result of this request. Describe what you can verify without taking any action: " +
        text,
    );
  }
  const local =
    number !== undefined ||
    shortcuts.match(text, config.language) ||
    isWorkflow(text);
  // Trying the whole request again could send or buy something twice.
  if (!local && (act === "carry" || request.steps?.length)) return goOn();
  return run(text, number);
});
// `given` is a step that Jarvis's own box asked for, not words to understand.
// `Other` stands in for the AI, for a program that asked for the screen.
async function run(input, command, given, Other) {
  if (desktopCommand(input))
    return end("note", tr("Type computer commands in the bar."));
  if (windowOnly.active && !windowOnly.pin) {
    request = undefined;
    return end("note", tr(lostWindow));
  }
  if (browserCommand(input))
    return end("note", tr("Type browser commands in the bar."));
  acted = false;
  if (command === undefined) numbers.clear();
  const numbered = command !== undefined && [{ action: "numbers", command }];
  const { to, result, steps } = given
    ? { steps: [given] }
    : route(input, {
        workflow: isWorkflow,
        numbers: () => numbered,
        shortcuts,
        language: config.language,
        allow: () => !Other,
      });
  const saved = to === "workflow";
  const [step] = (to === "number" ? result : steps) ?? [];
  const target = !step && pointTarget(input, config.language);
  // File operations stay local on GNOME. Replay still requests sharing.
  const localWorkflow = driver.gnome && saved && managesWorkflows(input);
  if (!saved && !step && !target && !Other && !(configured() && agreed())) {
    ui("draft", input);
    setup.open(configured() ? "share" : "ai");
    return;
  }
  // This ends what ran before. The request itself has only just begun.
  tracker.starting = true;
  if (live) live.interrupt();
  else cancel();
  tracker.starting = false;
  // Another program's turn is over once anybody asks for something.
  if (Other || live instanceof Outside) {
    live?.close();
    live = null;
  }
  watchEscape();
  clearTimeout(idleTimer);
  const token = epoch;
  busy = true;
  waiting = false;
  ui("busy", true);
  try {
    // Only grant a release window to Enter already held at submission.
    // A button submit or a later keypress must use the normal input guard.
    driver.beginInput?.();
    const enterHeld = driver.enterHeld?.();
    const keys = enterHeld ? driver.heldKeys?.() : [];
    let window, forced;
    const focusVersion = barFocusVersion;
    // Wayland has no local control map. Don't open GNOME's screen-sharing
    // dialog just to report that a number command has no matching control.
    if (!localWorkflow && (command === undefined || !compositor))
      ({ window, forced } = (await release()) ?? {});
    if (token !== epoch) return;
    // Keys must reach the window people came from, however they sent this.
    if (
      enterHeld ||
      (window && (forced || ["press", "type"].includes(step?.action)))
    ) {
      await waitKeys(driver.waitForEnterRelease, {
        signal: guard.signal,
        window,
        releasing: forced && window ? focusVersion : undefined,
        keys,
      });
      if (token !== epoch) return;
    }

    await followScreen({ pointer: !!step && atPointer([step]) });
    if (token !== epoch) return;
    if (windowOnly.active) {
      await rested();
      if (token !== epoch) return;
      await windowOnly.verify();
      if (token !== epoch) return;
    }
    if (saved) {
      await delay(35);
      if (token !== epoch) return;
      const { signal } = guard;
      let kind = "done";
      const result = await runWorkflow(input, false, () => (kind = "reply"));
      if (token !== epoch || signal.aborted) return;
      // Taking over pauses a workflow like any other request.
      if (result.startsWith("Paused · ")) stop(result);
      else finish(tr(result), kind);
      return;
    }
    if (step) {
      if (!["label", "open", "record"].includes(step.action)) await delay(35);
      if (token !== epoch) return;
      const result =
        step.action === "numbers"
          ? await navigate(step.command)
          : await act(steps, true);
      if (token !== epoch) return;
      if (result !== handOver) {
        shortcuts.completed(step);
        const done = tr("Done");
        // Advice about the numbers isn't a success. It goes in the bar.
        const note = step.action === "numbers" && result && result !== done;
        finish(
          result || (step.action === "scroll" ? tr("Scroll sent") : done),
          note ? "note" : "done",
        );
        return;
      }
    }
    if (target) {
      arm();
      status(tr("Looking at your screen"));
    }
    // “Click Search” presses the one button with that name, and it still asks
    // where a click on it would.
    const named = !Other && pressedName(input);
    const item = named && (await guard.named(named));
    if (token !== epoch) return;
    if (item) {
      await guard.select(item);
      if (token !== epoch) return;
      await act([{ action: "click", x: item.x, y: item.y }], true);
      if (token === epoch) finish(tr("Done"));
      return;
    }
    if (await guard.point(input, config.language)) {
      if (token === epoch) finish(tr("Marked"));
      return;
    }
    if (token !== epoch) return;
    if (!configured()) {
      finish(tr("Couldn’t find that on your screen."), "reply");
      return;
    }
    if (!Other && !agreed()) {
      setup.open("share");
      finish(tr("Couldn’t find that on your screen."), "reply");
      return;
    }
    const client = connect(Other);
    waiting = true;
    const request = client.ask(input);
    // Realtime starts its own epoch synchronously inside ask().
    const requestEpoch = epoch;
    await request.catch((e) => {
      if (requestEpoch === epoch) client.fail(e.message);
    });
  } catch (e) {
    if (token === epoch) stop(e.message);
  }
}
function windowFor(file, options) {
  const type = mac ? "panel" : driver.windowTypes?.[file];
  const win = new BrowserWindow({
    frame: false,
    transparent: true,
    resizable: false,
    hasShadow: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    ...(type && { type }),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false,
    },
    ...options,
  });
  onTop(win);
  everywhere(win);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, file + ".html"));
  return win;
}
function cleanup() {
  clearThinkingBar();
  visibility?.cancelFocus?.();
  browser.close();
  numbers.clear();
  guard.reset();
  epoch++;
  disarm();
  stopActiveWatch?.();
  stopActiveWatch = null;
  clearTimeout(idleTimer);
  clearTimeout(escapeTimer);
  clearTimeout(clearMarks);
  updates.close();
  driver.close?.();
  closeLabelWorker();
  live?.close();
  live = null;
  auth?.close();
  auth = null;
  whisper?.close();
  ears?.close();
  onDevice?.close();
  setup?.close();
  hold?.close();
  desk?.close();
  buddy?.close();
  controls?.stop();
}
if (
  !app.requestSingleInstanceLock({ waylandOnly }) ||
  process.argv.includes("--stop")
)
  app.quit();
else
  app.whenReady().then(() => {
    startedAtLogin = login.launchedAtLogin();
    if (!waylandOnly) login.repair();
    const systemLanguages = app.getPreferredSystemLanguages();
    locale = language(systemLanguages[0] || app.getLocale());
    expectLanguages(systemLanguages);
    configPath = path.join(app.getPath("userData"), "preferences.json");
    if (driver.gnome) {
      const file = path.join(app.getPath("userData"), "gnome-session");
      driver.portal.token = {
        load: () => {
          try {
            return fs.readFileSync(file, "utf8");
          } catch {
            return null;
          }
        },
        save: (token) => fs.writeFileSync(file, token, { mode: 0o600 }),
        clear: () => fs.rmSync(file, { force: true }),
      };
      // GNOME has its own stop button. Stop listening too, not just sharing.
      driver.portal.ended = (message) => {
        if (busy || voice) stop(message);
      };
    }
    if (fs.existsSync(configPath)) {
      try {
        const saved = JSON.parse(fs.readFileSync(configPath, "utf8"));
        if (saved && typeof saved === "object")
          config = waylandOnly ? { language: saved.language } : askLess(saved);
      } catch {
        console.warn("Could not read preferences. Using defaults.");
      }
    }
    if (!waylandOnly) {
      const own = (name) => path.join(app.getPath("userData"), name);
      memory = new Memory(own("memory.json"));
      history = new History(own("history.json"));
      try {
        results = JSON.parse(fs.readFileSync(testFile(), "utf8"));
      } catch {
        // Nobody ran it yet.
      }
    }
    packagedWhisper();
    openEars();
    useConnectorFolder(path.join(app.getPath("userData"), "connector"));
    // Voice works with every model here. Keep the choice of anyone who made one.
    if (whisper) config = { localVoice: true, ...config };
    session.defaultSession.setDisplayMediaRequestHandler((req, callback) => {
      if (waylandOnly || req.frame !== bar.webContents.mainFrame)
        return callback(null);
      sharing.answer(callback);
    });
    overlay = windowFor("overlay", {
      focusable: false,
      ...primary().bounds,
    });
    overlay.setIgnoreMouseEvents(true);
    if (windows)
      unseen = new Unseen({
        win: overlay,
        leftOut: () => driver.leftOut(overlay.getNativeWindowHandle()),
        showing: () => pointing || veiled,
      });
    if (mac) redraw = new Redraw(overlay, coverScreen);
    bar = windowFor("bar", compact);
    if (windows) trueFocus(bar, () => driver.active());
    toBar = mail(bar.webContents);
    visibility = new Visibility(bar, driver, driver.leaving && barLeaves);
    if (waylandOnly)
      bar.on("blur", () => {
        previous = undefined;
      });
    bar.on("focus", barFocused);
    if (linux && !waylandOnly)
      bar.on("show", () => {
        position();
        layout.appeared();
      });
    // Dragged to another display, Windows sizes it again.
    if (windows) bar.on("moved", trimBar);
    bar.webContents.on("before-input-event", (_, input) => barTyped(input));
    bar.setBounds(layout.place(primary().workArea, null));
    trimBar();
    driver.steady?.().catch(() => {});
    if (mac)
      systemPreferences.subscribeWorkspaceNotification(
        "NSWorkspaceDidActivateApplicationNotification",
        () => lastApp.look(),
      );
    if (process.platform === "win32")
      stopActiveWatch = watchActiveWindow(bar, () => {
        if (!setup?.coach?.isFocused()) noteWindow();
      });
    if (!waylandOnly) {
      // Before the first connection, while the windows load.
      trustSystem();
      followSystemProxy(session.defaultSession);
      // Somebody who comes back from their VPN program may have just turned it
      // on or off. ChatGPT and live conversations don't ask before they connect.
      const refresh = () => followProxy(provider());
      refresh();
      app.on("browser-window-focus", refresh);
      onDevice = new OnDevice({
        programs: packagedPrograms("llama"),
        translated: windows && app.runningUnderARM64Translation,
        folder: path.join(app.getPath("userData"), "models"),
        changed: (state) => setup?.send("onDevice", state),
      });
      setup = new Setup({
        permissions: permissionState,
        transcribe: (audio, signal, clip) => {
          const language = languageCode(config.language);
          return transcribe(audio, fetch, signal, language, tr, clip);
        },
        isScroll: (text) =>
          shortcuts.match(text, config.language)?.action === "scroll",
        stopListening: () => {
          ui("reset");
          bar.hide();
        },
        showBar: show,
        guideBar: (card) =>
          ui(
            "practice",
            card && {
              title: card.title,
              text: card.text,
              button: card.done ? card.next : card.skip,
            },
          ),
        focusBar: (last) => {
          if (bar.isDestroyed() || busy || voice || reviewing()) return;
          bar.show();
          bar.focus();
          ui("focus", last ? "last" : undefined);
        },
        remember,
      });
    }
    const toggle = () => {
      if (!bar.isVisible() && setup?.pressed()) return;
      if (bar.isVisible() && bar.isFocused()) {
        stop();
        hideBar();
      } else {
        open();
      }
    };
    if (!waylandOnly) desk = new Desk({ tr });
    applyControl();
    if (!linux)
      buddy = new Buddy({
        cursor: () => screen.getCursorScreenPoint(),
        hidden: (win) =>
          !windows || driver.leftOut(win.getNativeWindowHandle()),
      });
    // A press opens and closes the bar. Held down, it talks until they let go.
    hold = new Hold();
    const talk = () => {
      if (hold.repeating) return;
      if (!bar.isVisible() && setup?.pressed()) return;
      toggle();
      hold.watch(
        shortcut,
        async () => {
          if (config.voice === false || setup?.active) return;
          if (!bar.isVisible()) await show({ listen: false });
          if (busy) stop();
          ui("held", true);
        },
        () => ui("held", false),
      );
    };
    hotkey = new Hotkey(globalShortcut, talk, {
      needsShift: driver.needsShift,
    });
    // GNOME and the Wayland-only mode set their shortcut in the desktop.
    boxShortcut = new Hotkey(
      globalShortcut,
      () => {
        if (bar.isVisible() && bar.isFocused()) return hideBar();
        if (setup?.active) return setup.returnToWindow();
        choose("box");
      },
      { usual: [mac ? "Command+Shift+Space" : "Control+Shift+Space"] },
    );
    stopShortcut = new Hotkey(globalShortcut, () => stop(), { usual: [] });
    if (!driver.gnome && !waylandOnly)
      hotkey.start(config.shortcut).then(async (value) => {
        shortcut = value;
        // An empty one was turned off on purpose.
        if (config.boxShortcut !== "")
          await boxShortcut.start(config.boxShortcut);
        if (config.stopShortcut) await stopShortcut.start(config.stopShortcut);
        refreshSettings();
        presence.refresh();
      });
    presence = new Presence({ state: presenceState, choose, tr });
    applyPresence();
    if (!waylandOnly) updates.schedule(config.automaticUpdates);
    // Read before anyone asks, and not while everything else still starts.
    if (windows) setTimeout(() => installed.refresh(), 4000).unref();
    // macOS activates the app on its first launch. That must not reveal a
    // login start; a later Dock click still opens the bar.
    app.on("activate", (_, visible) => {
      if (setup?.active) return visible ? undefined : setup.returnToWindow();
      if (!startedAtLogin || barReady) open();
    });
    app.on("second-instance", (_, argv, _cwd, data) => {
      if (argv.includes("--stop")) {
        stop();
        if (!bar.isDestroyed()) bar.hide();
      } else if (argv.includes("--settings") && !waylandOnly)
        choose("settings");
      else if (
        !argv.includes(LOGIN_FLAG) &&
        Boolean(data?.waylandOnly) === waylandOnly
      )
        open();
    });
    const unchanged = watchDisplays(screen, mac);
    function displayChanged(_, display, metrics) {
      if (bar.isDestroyed()) return;
      if (unchanged(display, metrics)) return position();
      if (
        busy ||
        voice ||
        reviewing() ||
        numbers.active ||
        numberedEpoch === epoch ||
        windowOnly.pin
      )
        stop(tr("Display changed. Ask again."));
      if (manyScreens) refreshSettings();
      position();
    }
    screen.on("display-metrics-changed", displayChanged);
    screen.on("display-removed", (event, display) => {
      workScreen.removed(display.id);
      displayChanged(event, display);
    });
    if (manyScreens || waylandOnly) screen.on("display-added", displayChanged);
    // A login launch waits in the tray; the shortcut and tray menu still work.
    bar.once("ready-to-show", () => {
      barReady = true;
      if (startedAtLogin) return;
      if (!waylandOnly && !config.onboarded)
        return setup.open(config.setupStep || "welcome");
      if (process.argv.includes("--settings") && !waylandOnly)
        return choose("settings");
      visibility.showOnReady(show, voice);
    });
    bar.on("closed", () => {
      cleanup();
      app.quit();
    });
  });
app.on("will-quit", () => {
  cleanup();
  globalShortcut.unregisterAll();
});
