// Settings, one page at a time inside the bar. Changes apply at once. If one
// can't be saved, the control goes back and the page says why.
let page = "";
const followsWindow = () =>
  prefs.screens?.some((s) => s.id === "auto" && s.selected);
const here = () =>
  tr(
    prefs.platform === "darwin"
      ? "this Mac"
      : prefs.platform === "win32"
        ? "this PC"
        : "this computer",
  );
const set = async (name, value) =>
  applyPrefs(await sky.invoke("set", name, value));
// Run something from a page and show its problem there, not over it.
const attempt = (fn) => async (value) => {
  $("settings").querySelector(".problem")?.remove();
  try {
    await fn(value);
  } catch (error) {
    const text = tr(reason(error));
    $("settings").append(h("p.problem", { role: "alert" }, text));
    throw error;
  }
};
const quietly = (fn) => (value) => attempt(fn)(value).catch(() => {});
const languageName = (id) => {
  const entry = prefs.languages.find((l) => l.id === id);
  return entry?.native || entry?.label || tr("Automatic");
};
const modeNames = {
  act: "Background",
  drive: "Drive",
  rehearse: "Dry run: shows each step, does nothing",
  guide: "Guide: points, and you do it",
};
const askNames = {
  matters: "Moving, sending, buying, deleting",
  all: "Every click and keystroke",
  never: "Only payments, terms and passwords",
};
function accessRows() {
  const { input, screen, mic } = prefs.permissions;
  const fix = (action) => () =>
    prefs.platform === "darwin" && action !== "mic"
      ? sky.invoke("openSetup", "access").catch(fail)
      : sky.invoke("permissions", action).then(watchAccess, fail);
  const rows = [];
  const add = (title, detail, state, action) => {
    const off = ["allow", "settings", "help", "restricted"].includes(state);
    rows.push({
      off,
      node: off
        ? h(
            "button.ln",
            { onclick: fix(action), disabled: state === "restricted" },
            h("span.st.no"),
            words(
              title,
              state === "restricted"
                ? tr("Turned off by whoever manages this computer")
                : detail,
            ),
            h(
              "span.r",
              null,
              h(
                "span.btn.sec.sm",
                null,
                tr(state === "help" ? "Help" : "Turn on"),
              ),
            ),
          )
        : row(title, detail, tr("On"), "ok"),
    });
  };
  if (prefs.voice) add(tr("Microphone"), tr("To hear you"), mic, "mic");
  if (prefs.platform === "win32") return rows;
  const action = prefs.platform === "linux" ? "help" : "input";
  add(
    tr("Click and type"),
    tr("Only when you ask for something"),
    input,
    action,
  );
  add(
    tr("See your screen"),
    tr("To find the right button"),
    screen,
    prefs.platform === "linux" ? "help" : "screen",
  );
  return rows;
}
// Access changes in System Settings. Notice when people come back.
async function watchAccess() {
  applyPrefs(await sky.invoke("settings"));
}
window.addEventListener("focus", () => {
  if (page === "access" || page === "main") watchAccess().catch(() => {});
});

function aiLine() {
  if (!prefs.configured) return tr("Not set up yet");
  const name = modelName(prefs.model);
  return tr(serviceName(prefs.provider)) + (name ? ", " + name : "");
}
function aiStatus() {
  const id = prefs.provider;
  if (id === "chatgpt") return tr("Signed in");
  if (["here", "ollama", "studio", "minicpm"].includes(id))
    return tr("On {computer}", { computer: here() });
  const saved = prefs.credentials[id];
  if (id === "custom") return prefs.customBaseUrl;
  return saved?.env
    ? tr("Key from {variable}", { variable: saved.env })
    : tr("Key saved on {computer}", { computer: here() });
}
// Where the sound goes. Only ChatGPT works both ways without a live
// conversation, so only there it's a choice.
function hearing() {
  const computer = { computer: here() };
  if (prefs.provider !== "chatgpt")
    return tip(
      prefs.hears === "ai"
        ? tr("{service} hears you directly while you talk.", {
            service: tr(serviceName(prefs.provider)),
          })
        : tr(
            "Speech is turned into text on {computer}. The sound is never saved or sent.",
            computer,
          ),
    );
  if (!prefs.voice) return null;
  const direct = prefs.hears === "ai";
  // Starting the connector tells whether this model can hear. No sound or
  // picture goes anywhere, and the page is drawn again with the answer.
  if (direct && prefs.deaf === null) sky.send("warm");
  const able = direct && prefs.deaf && hearer();
  return [
    toggles(
      tr("Turn speech into text on {computer}", computer),
      tr(
        !direct
          ? "The sound is never saved or sent"
          : prefs.deaf
            ? "Off. This ChatGPT model can’t hear you."
            : "Off. ChatGPT hears you directly.",
      ),
      !direct,
      attempt((on) => set("localVoice", on)),
      { warn: direct && prefs.deaf },
    ),
    able &&
      section(
        "ai",
        tr("Choose another model"),
        tr("{model} can hear you", { model: modelName(able) }),
      ),
  ];
}
// A ChatGPT model that can hear, preferably one from the short list.
const hearer = () =>
  chatModels.find((m) => prefs.hearers.includes(m.id))?.id || prefs.hearers[0];
const connect = async (connection, model) => {
  const saved = await sky.invoke("connect", { connection, model });
  if (saved) applyPrefs(saved);
  return saved;
};

// Identify the destination even when a model or permission changes the rows.
const section = (name, title, detail, props) =>
  opens(title, detail, () => go(name), { ...props, "data-page": name });

let checkResults = [],
  checking = false,
  checkError = false,
  navigation = 0;
function checkButton(label) {
  const button = btn("sec", tr(checking ? "Testing…" : label), async () => {
    if (checking) return;
    const visit = navigation;
    let shown = false;
    checkError = false;
    checking = button.disabled = true;
    button.textContent = tr("Testing…");
    try {
      const result = await sky.invoke("testAccess");
      if (visit !== navigation) return;
      checkResults = result;
      checking = false;
      go("checks");
      shown = true;
    } catch {
      if (visit === navigation) checkError = true;
    } finally {
      checking = false;
      if (!shown && ["access", "checks"].includes(page)) applyPrefs(prefs);
    }
  });
  button.disabled = checking;
  return button;
}
// Rows that the bar and the Settings window both have.
const showRow = () =>
  prefs.platform !== "linux" &&
  row(
    tr("Show Jarvis in"),
    "",
    segments(
      tr("Show Jarvis in"),
      [
        ["bar", tr(prefs.platform === "darwin" ? "Menu bar" : "Tray")],
        ["dock", tr(prefs.platform === "darwin" ? "Dock" : "Taskbar")],
        ["both", tr("Both")],
      ],
      prefs.show,
      attempt((value) => set("show", value)),
    ),
  );
const loginRow = () =>
  prefs.startAtLoginAvailable &&
  toggles(
    tr("Open at login"),
    "",
    prefs.startAtLogin,
    attempt((on) => sky.invoke("startAtLogin", on).then(applyPrefs)),
  );
const dailyRow = () =>
  prefs.packaged &&
  toggles(
    tr("Check every day"),
    "",
    prefs.automaticUpdates,
    attempt((on) => set("automaticUpdates", on)),
  );
const toleranceRow = () =>
  row(
    tr("Pause when I move the mouse"),
    "",
    segments(
      tr("Pause when I move the mouse"),
      [
        ["sensitive", tr("Easily")],
        ["standard", tr("Normal")],
        ["controller", tr("Less")],
      ],
      prefs.pointerMode,
      attempt((mode) => set("pointerMode", mode)),
    ),
  );
const screenRows = () => [
  prefs.screens?.length > 0 &&
    h(".lab", null, tr("Screen to share until you quit")),
  prefs.screens?.length > 0 &&
    choices(
      tr("Screen to share until you quit"),
      prefs.screens.map(({ id, main, label, width, height }, i) =>
        id === "auto"
          ? {
              value: id,
              title: tr("The screen I’m using"),
              detail: tr("Follows the window you work in"),
            }
          : {
              value: id,
              // The first one in the list is the choice above.
              title: main
                ? tr("Main screen")
                : tr("Screen {number}", { number: i }),
              detail: [label, width + " × " + height]
                .filter(Boolean)
                .join(" · "),
            },
      ),
      prefs.screens.find((s) => s.selected)?.id,
      attempt((id) => set("workScreen", id)),
    ),
];
const sharingRows = () => [
  (prefs.windowSupported || prefs.oneWindow) &&
    toggles(
      tr("One window only"),
      prefs.oneWindow
        ? tr(
            "Focus the window, open the bar with your shortcut and type “use this window”.",
          )
        : tr("Keep other windows out of view."),
      prefs.oneWindow,
      attempt((on) => set("oneWindow", on)),
    ),
  prefs.canHideVaults &&
    toggles(
      tr("Hide password managers"),
      tr("They’re painted black in every picture."),
      prefs.hideVaults,
      attempt((on) => set("hideVaults", on)),
    ),
  prefs.controlNames &&
    toggles(
      tr("Share button names"),
      tr("Helps your AI find things. Names can include private text."),
      prefs.shareControls,
      attempt((on) => set("shareControls", on)),
    ),
];
const pages = {
  main() {
    const off = accessRows().some((r) => r.off);
    return [
      section("ai", tr("Your AI"), aiLine()),
      section(
        "voice",
        tr("Voice"),
        !prefs.voice
          ? tr("Off")
          : prefs.deaf
            ? tr("This ChatGPT model can’t hear you")
            : prefs.hears === "ai"
              ? tr("Heard by {service}", {
                  service: tr(serviceName(prefs.provider)),
                })
              : tr("Turned into text on {computer}", { computer: here() }),
        { warn: prefs.voice && prefs.deaf },
      ),
      section("mode", tr("What it does"), tr(modeNames[prefs.mode])),
      section("ask", tr("Ask before"), tr(askNames[prefs.reviewMode])),
      section(
        "access",
        tr("Access"),
        tr(off ? "Something is off" : "Everything is on"),
        { warn: off },
      ),
      section(
        "shortcut",
        tr("Shortcut"),
        prefs.shortcutKeys.join(" ") || tr("Not set"),
        { warn: !prefs.shortcutKeys.length && !prefs.shortcutFixed },
      ),
      showRow(),
      loginRow(),
      section("more", tr("More"), "", {
        value: tr("Version {version}", { version: prefs.version }),
      }),
    ];
  },
  ai() {
    const service = serviceFor(prefs.provider);
    const chat = prefs.provider === "chatgpt";
    const list = chat
      ? chatModels.map((m) => ({ ...m, connection: "chatgpt" }))
      : (service?.models || []).filter((m) => !m.live || m.id === prefs.model);
    const current = prefs.provider + " " + prefs.model;
    const key = (m) => m.connection + " " + m.id;
    if (prefs.model && !list.some((m) => key(m) === current))
      list.push({
        connection: prefs.provider,
        id: prefs.model,
        name: modelName(prefs.model),
        detail: tr("The one you chose"),
      });
    const pair = livePair(prefs.provider);
    const live = isLive(prefs.provider);
    const name = tr(serviceName(prefs.provider));
    return [
      section(
        "switch",
        name,
        prefs.configured ? aiStatus() : tr("Not set up yet"),
        { value: tr("Switch") },
      ),
      list.length > 0 && h(".lab", null, tr("Model")),
      list.length > 0 &&
        choices(
          tr("Model"),
          list.map((m, i) => ({
            value: key(m),
            title: m.name,
            detail: tr(m.detail),
            badge: !i && list.length > 1 && !live && tr("Suggested"),
          })),
          current,
          attempt((value) => {
            const at = value.indexOf(" ");
            return connect(value.slice(0, at), value.slice(at + 1));
          }),
        ),
      (chat ||
        browsable.includes(prefs.provider) ||
        ["custom", "ollama"].includes(prefs.provider)) &&
        section("models", tr("More models"), ""),
      chat &&
        row(
          tr("Speed"),
          tr("Fast uses more of your plan"),
          segments(
            tr("Speed"),
            [
              ["", tr("Normal")],
              ["priority", tr("Fast")],
            ],
            prefs.speed === "ultrafast" ? "priority" : prefs.speed,
            attempt((value) => set("speed", value)),
          ),
        ),
      pair &&
        toggles(
          tr("Live conversation"),
          live
            ? followsWindow()
              ? tr(
                  "Your voice and the screen with the active window go to {service} until you stop.",
                  { service: name },
                )
              : tr("Your voice and screen go to {service} while you talk", {
                  service: name,
                })
            : tr("Follows along as you talk. Costs more."),
          live,
          attempt((on) => {
            // Each way keeps the model somebody chose for it.
            const { connection, id } = on ? pair.live : pair.quiet;
            return connect(connection, prefs.models[connection] || id);
          }),
        ),
    ];
  },
  models() {
    const list = h("div", null, tip(tr("Looking…")));
    const find = h("input.find", {
      placeholder: tr("Search models"),
      "aria-label": tr("Search models"),
    });
    sky.invoke("models").then(
      (models) => {
        find.oninput = () => {
          const query = find.value.trim().toLowerCase();
          const shown = models
            .filter((m) => m.id.toLowerCase().includes(query))
            .slice(0, 60);
          list.replaceChildren(
            shown.length
              ? choices(
                  tr("Model"),
                  shown.map((m) => ({
                    value: m.id,
                    title: modelName(m.id),
                    detail: modelName(m.id) === m.id ? "" : m.id,
                  })),
                  prefs.model,
                  attempt(async (id) => {
                    if (await connect(prefs.provider, id)) go("ai");
                  }),
                )
              : tip(
                  prefs.provider === "custom"
                    ? tr("Nothing found. Try another name.")
                    : tr("Nothing found. Only models that can see are listed."),
                ),
          );
        };
        find.oninput();
      },
      (error) => list.replaceChildren(tip(tr(reason(error)), "warn")),
    );
    return [find, list];
  },
  switch() {
    const setup = (step) => () => sky.invoke("openSetup", step).catch(fail);
    const variable = prefs.credentials.openrouter?.env;
    const router =
      variable &&
      !["openrouter", "routerlive"].includes(prefs.provider) &&
      opens(
        "OpenRouter",
        tr("Key from {variable}", { variable }),
        quietly(async () => {
          router.disabled = true;
          try {
            if (
              (await connect("openrouter", prefs.models.openrouter)) &&
              page === "switch"
            )
              go("ai");
          } finally {
            router.disabled = false;
          }
        }),
      );
    return [
      opens("ChatGPT", tr("Uses the plan you already have"), setup("chatgpt")),
      opens(
        tr("On {computer}", { computer: here() }),
        tr("Private and free. One 1.9 GB download."),
        setup("local"),
      ),
      router,
      opens(
        tr("API key"),
        tr("OpenAI, Google, OpenRouter, Vercel and more"),
        setup("key"),
      ),
      opens(
        tr("Your own server"),
        tr("On your network or online"),
        setup("server"),
      ),
      tip(tr("Your current AI stays connected until the new one works.")),
    ];
  },
  voice() {
    return [
      toggles(
        tr("Voice"),
        tr(prefs.voice ? "Say it instead of typing" : "You can still type"),
        prefs.voice,
        attempt((on) => set("voice", on)),
      ),
      section("language", tr("Language"), languageName(prefs.language)),
      prefs.voice && section("microphone", tr("Microphone"), ""),
      section(
        "speaking",
        tr("Spoken replies"),
        tr(prefs.speakReplies ? "On" : "Off"),
      ),
      prefs.voice &&
        toggles(
          tr("Start listening when Jarvis opens"),
          prefs.hears === "ai" &&
            !prefs.deaf &&
            (followsWindow()
              ? tr(
                  "Your voice and the screen with the active window go to {service} until you stop. This can cost money.",
                  { service: tr(serviceName(prefs.provider)) },
                )
              : tr(
                  "Your voice and screen go to {service} until you stop. This can cost money.",
                  { service: tr(serviceName(prefs.provider)) },
                )),
          prefs.autoListen,
          attempt((on) => set("autoListen", on)),
        ),
      prefs.voice &&
        !isLive(prefs.provider) &&
        toggles(
          tr("Keep listening after a request"),
          tr(
            "Off: the microphone closes once Jarvis has your request. On: everything it hears becomes a request.",
          ),
          prefs.keepListening,
          attempt((on) => set("keepListening", on)),
        ),
      ...[hearing()].flat(),
    ];
  },
  microphone() {
    const list = h("div");
    navigator.mediaDevices.enumerateDevices().then((devices) => {
      // "default" and "communications" stand for another one in the list.
      const mics = devices.filter(
        ({ kind, deviceId, label }) =>
          kind === "audioinput" &&
          label &&
          !["", "default", "communications"].includes(deviceId),
      );
      const { microphone } = prefs;
      if (microphone && !mics.some((m) => m.deviceId === microphone))
        mics.push({ deviceId: microphone, label: tr("Not connected") });
      list.replaceChildren(
        choices(
          tr("Microphone"),
          [
            {
              value: "",
              title: tr("Automatic"),
              detail: tr("The one your system uses"),
              badge: tr("Suggested"),
            },
            ...mics.map((m) => ({ value: m.deviceId, title: m.label })),
          ],
          microphone,
          attempt((id) => set("microphone", id)),
        ),
      );
    }, fail);
    return [
      list,
      tip(tr("If it’s unplugged, your system’s microphone takes over.")),
    ];
  },
  speaking() {
    const voices = localVoices(globalThis.speechSynthesis?.getVoices() || []);
    const { language, locale } = prefs;
    const mine = (language !== "auto" && language) || locale || "en";
    const near = voices.filter((v) => v.lang.slice(0, 2) === mine.slice(0, 2));
    const list = near.length ? near : voices;
    const { cloudVoice } = prefs;
    if (!voices.length && !cloudVoice && !prefs.canCloudVoice)
      return [
        tip(
          tr(
            "No voice found on {computer}. Add one in your system’s speech settings.",
            { computer: here() },
          ),
          "warn",
        ),
      ];
    return [
      toggles(
        tr("Spoken replies"),
        tr("Reads answers aloud. Esc or Stop ends it."),
        prefs.speakReplies,
        attempt((on) => set("speakReplies", on)),
      ),
      row(
        tr("Speaking speed"),
        "",
        segments(
          tr("Speaking speed"),
          [
            [0.8, tr("Slow")],
            [1, tr("Normal")],
            [1.25, tr("Fast")],
          ],
          prefs.speakRate,
          attempt((rate) => set("speakRate", rate)),
        ),
      ),
      row(
        tr("Voice engine"),
        "",
        segments(
          tr("Voice engine"),
          [
            ["", here()],
            ["openai", tr("OpenAI (cloud)")],
          ],
          cloudVoice ? "openai" : "",
          attempt((engine) =>
            set("cloudVoice", engine && prefs.cloudVoices[0]),
          ),
        ),
      ),
      cloudVoice &&
        choices(
          tr("OpenAI voice"),
          prefs.cloudVoices.map((voice) => ({
            value: voice,
            title: voice[0].toUpperCase() + voice.slice(1),
          })),
          cloudVoice,
          attempt((voice) => set("cloudVoice", voice)),
        ),
      choices(
        tr("Speaking voice"),
        [
          {
            value: "",
            title: tr("Automatic"),
            detail: tr("Fits the language of the answer"),
            badge: tr("Suggested"),
          },
          ...list.map((v) => ({
            value: v.voiceURI,
            title: v.name,
            detail: v.lang,
          })),
        ],
        list.some((v) => v.voiceURI === prefs.speakVoice)
          ? prefs.speakVoice
          : "",
        attempt((voice) => set("speakVoice", voice)),
      ),
      two(
        btn("sec", tr("Hear it"), () =>
          speaker.say(tr("This is how I sound."), {
            voice: prefs.speakVoice,
            cloudVoice,
            rate: prefs.speakRate,
            language: prefs.locale || "en",
          }),
        ),
      ),
      tip(
        !cloudVoice
          ? tr(
              "Only voices on {computer} are used. The microphone waits while it speaks.",
              { computer: here() },
            )
          : prefs.canCloudVoice
            ? tr(
                "The text of each answer goes to OpenAI with your key, which costs a little. Without a connection, a voice on {computer} speaks.",
                { computer: here() },
              )
            : tr(
                "OpenAI’s voices need an OpenAI key, which you can add under Models. Until then a voice on {computer} speaks.",
                { computer: here() },
              ),
        cloudVoice && !prefs.canCloudVoice && "warn",
      ),
    ];
  },
  language() {
    const find = h("input.find", {
      placeholder: tr("Search {count} languages", {
        count: prefs.languages.length,
      }),
      "aria-label": tr("Search languages"),
    });
    const list = h("div");
    const all = [
      {
        value: "auto",
        title: tr("Automatic"),
        detail: tr("Switches as you do"),
        badge: tr("Suggested"),
      },
      ...prefs.languages.map((l) => ({
        value: l.id,
        title: l.native || l.label,
        detail:
          l.whisper === false && prefs.hears === "here"
            ? tr("Typing only")
            : l.native && l.native !== l.label
              ? l.label
              : "",
      })),
    ];
    find.oninput = () => {
      const query = find.value.trim().toLowerCase();
      const shown = all.filter(
        (l) =>
          // Some have no name on this computer. A search by code finds them.
          (query || l.title !== l.value) &&
          (l.value + " " + l.title + " " + l.detail)
            .toLowerCase()
            .includes(query),
      );
      list.replaceChildren(
        shown.length
          ? choices(
              tr("Language"),
              shown,
              prefs.language,
              attempt((id) => set("language", id)),
            )
          : tip(tr("No language with that name.")),
      );
    };
    find.oninput();
    return [find, list];
  },
  mode() {
    return [
      choices(
        tr("What it does"),
        [
          {
            value: "act",
            title: tr("Background"),
            detail: tr("Clicks and types for you. Your pointer stays yours."),
          },
          // Linux has one pointer, which Jarvis always moves in the open.
          prefs.platform !== "linux" && {
            value: "drive",
            title: tr("Drive"),
            detail: tr("Moves your own mouse. Touch it and Jarvis pauses."),
          },
          {
            value: "rehearse",
            title: tr("Dry run"),
            detail: tr("Shows each step on screen and does nothing."),
          },
          {
            value: "guide",
            title: tr("Guide"),
            detail: tr("Points at the next thing. You do the clicking."),
          },
        ].filter(Boolean),
        prefs.mode,
        attempt((mode) => set("mode", mode)),
      ),
      row(
        tr("How fast it works"),
        tr("Careful waits after every step, so you can follow along."),
        segments(
          tr("How fast it works"),
          [
            ["careful", tr("Careful")],
            ["normal", tr("Normal")],
            ["fast", tr("Fast")],
          ],
          prefs.pace,
          attempt((pace) => set("pace", pace)),
        ),
      ),
    ];
  },
  ask() {
    const never = prefs.reviewMode === "never";
    return [
      choices(
        tr("Ask before"),
        [
          {
            value: "matters",
            title: tr("Only when it matters"),
            detail: tr(
              "Accepting, signing in, sending, buying, moving, deleting or recording.",
            ),
            badge: tr("Suggested"),
          },
          {
            value: "all",
            title: tr("Every click and keystroke"),
            detail: tr("Slower. You approve each step."),
          },
          {
            value: "never",
            title: tr("Never"),
            detail: tr(
              "Only payments, terms, sign-ins, passwords and closing apps still ask.",
            ),
          },
        ],
        prefs.reviewMode,
        attempt((mode) => set("reviewMode", mode)),
      ),
      row(
        tr("Countdown"),
        tr("Without an answer in time, Jarvis doesn’t do it."),
        slider(
          tr("Countdown"),
          [1, 10],
          prefs.countdown,
          (s) => tr("{seconds} s", { seconds: s }),
          attempt((s) => set("countdown", s)),
        ),
      ),
      tip(
        tr(
          never
            ? "A wrong click could send or delete something. Stop still works at any time."
            : "You can always say or press Stop.",
        ),
        never && "warn",
      ),
    ];
  },
  access() {
    return [
      ...accessRows().map((r) => r.node),
      tip(tr("The test stays on {computer}.", { computer: here() })),
      checkError && tip(tr("Stop the current task and check again.")),
      two(checkButton("Check my computer")),
    ];
  },
  checks() {
    return [
      ...checkResults.map(({ name, detail, ok, skipped }) =>
        row(
          tr(name),
          tr(detail),
          tr(skipped ? "Skipped" : ok ? "Ready" : "Check"),
          skipped ? "" : ok ? "ok" : "no",
        ),
      ),
      tip(
        tr("No typing, clicks or recording. Results stay on {computer}.", {
          computer: here(),
        }),
      ),
      checkError && tip(tr("Stop the current task and check again.")),
      two(checkButton("Check again")),
    ];
  },
  shortcut() {
    if (prefs.shortcutFixed)
      return [
        tip(
          tr(
            "Your desktop doesn’t let apps set this. Add a shortcut in its keyboard settings that opens Jarvis.",
          ),
        ),
      ];
    return [
      caps(prefs.shortcutKeys),
      prefs.shortcutKeys.length
        ? tip(tr("Opens and hides Jarvis from any app."))
        : tip(tr("Not set"), "warn"),
      two(btn("sec", tr("Change"), () => recordShortcut())),
    ];
  },
  more() {
    return [
      section(
        "commands",
        tr("What you can say"),
        tr("Quick commands that skip your AI"),
      ),
      section(
        "instructions",
        tr("Instructions"),
        tr("How Jarvis should work with you"),
      ),
      ...screenRows(),
      // Where Jarvis moves the person's own pointer, a hand on it can pause.
      (prefs.platform === "linux" || prefs.mode === "drive") && toleranceRow(),
      ...sharingRows(),
      section("memory", tr("Memory"), tr(prefs.memory ? "On" : "Off")),
      section("history", tr("History"), tr(prefs.history ? "On" : "Off")),
      prefs.platform === "win32" &&
        section("apps", tr("Apps"), tr("What Jarvis can open by name")),
      prefs.platform === "win32" &&
        section(
          "browser",
          tr("Browser Jarvis may open"),
          prefs.browser || tr("None, ask me first"),
        ),
      section("updates", tr("Updates"), ""),
      opens(tr("Set up again"), "", () =>
        sky.invoke("openSetup", "welcome").catch(fail),
      ),
    ];
  },
  commands() {
    const own = prefs.languages.find((l) => l.id === prefs.language)?.examples;
    return [
      h(
        ".cmds",
        null,
        ...[
          ...(own && prefs.language !== "en"
            ? own.map((text) => ["“" + text + "”", ""])
            : []),
          ["“Scroll down”", "Any page"],
          ["“Open Calculator”", "Any app"],
          ["“Press Command A”", "Any keys"],
          ["“Type Hello”", "Where you’re typing"],
          ["“Show numbers”", "Then “Click 6”"],
          ["“Point to the Search button”", ""],
          ["“Take a screenshot”", "To the clipboard"],
          ["“Record 10”", "Seconds of video"],
        ].map(([say, what]) =>
          h("div", null, h("bdi", null, say), h("span", null, tr(what))),
        ),
      ),
      tip(tr("These happen right away, without your AI.")),
    ];
  },
  instructions() {
    const area = h("textarea.area", {
      "aria-label": tr("Instructions"),
      placeholder: tr("For example: use metric units, and keep emails short."),
      maxlength: 3000,
      dir: "auto",
    });
    area.value = prefs.preferences;
    return [
      area,
      tip(
        tr("Sent to {service} with your requests. Don’t put passwords here.", {
          service: tr(serviceName(prefs.provider)),
        }),
      ),
      two(
        btn(
          "pri",
          tr("Save"),
          quietly(async () => {
            await set("preferences", area.value);
            go("more");
          }),
        ),
      ),
    ];
  },
  apps() {
    const list = h("div", null, tip(tr("Looking…")));
    const find = h("input.find", {
      placeholder: tr("Search apps"),
      "aria-label": tr("Search apps"),
    });
    let found = { apps: [], complete: true };
    const draw = () => {
      const query = find.value.trim().toLowerCase();
      const shown = found.apps.filter(({ name }) =>
        name.toLowerCase().includes(query),
      );
      const rows = [
        ...shown.map(({ name, own }) =>
          row(
            name,
            own ? tr("Added by you") : "",
            own &&
              btn("sec", tr("Remove"), ask("remove", name), {
                "aria-label": tr("Remove {app}", { app: name }),
              }),
          ),
        ),
        shown.length
          ? tip(tr("{count} apps", { count: shown.length }))
          : tip(tr("No app with that name.")),
        !found.complete &&
          tip(
            tr("Windows didn’t answer, so some apps may be missing here."),
            "warn",
          ),
      ];
      list.replaceChildren(...rows.filter(Boolean));
    };
    const ask = (...args) =>
      quietly(async () => {
        const answer = await sky.invoke("apps", ...args);
        if (!answer) return;
        found = answer;
        draw();
      });
    find.oninput = draw;
    ask()();
    return [
      find,
      two(
        btn("sec", tr("Copy the list"), ask("copy")),
        btn("pri", tr("Add an app"), ask("add")),
      ),
      tip(
        tr(
          "Say “open” and a name. The list stays on {computer}. If an app is missing, add its file once.",
          { computer: here() },
        ),
      ),
      list,
    ];
  },
  browser() {
    const list = h("div", null, tip(tr("Looking…")));
    sky.invoke("browser").then(({ names, complete }) => {
      const { browser } = prefs;
      // One that’s gone stays here until a page is about to open in it.
      if (browser && !names.includes(browser)) names.push(browser);
      list.replaceChildren(
        choices(
          tr("Browser Jarvis may open"),
          [
            {
              value: "",
              title: tr("None, ask me first"),
              detail: tr("Only when you name a browser, a website or the web"),
            },
            ...names.map((name) => ({ value: name, title: name })),
          ],
          browser,
          attempt((name) =>
            sky.invoke("browser", "choose", name).then(applyPrefs),
          ),
        ),
        ...(complete
          ? []
          : [
              tip(
                tr(
                  "Windows didn’t answer, so some browsers may be missing here.",
                ),
                "warn",
              ),
            ]),
      );
    }, fail);
    return [
      list,
      tip(
        tr(
          "Requests that need the web then open there without a question. A missing app still isn’t replaced by its website, and Jarvis still asks before it sends or pays.",
        ),
      ),
    ];
  },
  memory() {
    const list = h("div");
    const add = h("input.find", {
      placeholder: tr("For example: I use metric units."),
      "aria-label": tr("Something to remember"),
      maxlength: 200,
      dir: "auto",
    });
    const line = (text, name, id) =>
      row(
        text,
        name,
        btn(
          "sec",
          tr("Forget"),
          quietly(async () =>
            show(await sky.invoke("memory", "remove", text, id)),
          ),
          { "aria-label": tr("Forget “{text}”", { text }) },
        ),
      );
    const show = ({ facts, apps }) => {
      const lines = [
        ...facts.map((text) => line(text, "")),
        ...Object.entries(apps).flatMap(([id, { name, notes }]) =>
          notes.map((text) => line(text, name, id)),
        ),
      ];
      list.replaceChildren(
        ...(lines.length ? lines : [tip(tr("Nothing yet."))]),
      );
    };
    const save = quietly(async () => {
      show(await sky.invoke("memory", "add", add.value));
      add.value = "";
    });
    add.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      save();
    };
    sky.invoke("memory").then(show, fail);
    return [
      toggles(
        tr("Memory"),
        tr("Say “Remember that…” or “Remember for this app that…”"),
        prefs.memory,
        attempt((on) => set("memory", on)),
      ),
      add,
      list,
      two(
        btn("pri", tr("Remember"), save),
        btn(
          "sec",
          tr("Forget everything"),
          quietly(async () => show(await sky.invoke("memory", "clear"))),
        ),
      ),
      tip(
        tr("Kept on {computer}, and sent to {service} with your requests.", {
          computer: here(),
          service: tr(serviceName(prefs.provider)),
        }),
      ),
    ];
  },
  history() {
    const list = h("div");
    const find = h("input.find", {
      placeholder: tr("Search what you asked"),
      "aria-label": tr("Search what you asked"),
      dir: "auto",
    });
    const show = (tasks) =>
      list.replaceChildren(
        ...(tasks.length
          ? tasks.map((task) =>
              row(
                task.text,
                new Date(task.at).toLocaleString() +
                  " · " +
                  tr("{count} steps", { count: task.steps.length }),
                h(
                  "div",
                  null,
                  btn(
                    "sec",
                    tr("Copy log"),
                    quietly(() => sky.invoke("history", "copy", task.at)),
                  ),
                  btn(
                    "sec",
                    tr("Practise"),
                    quietly(async () => {
                      await sky.invoke("history", "practice", task.at);
                      closeSettings();
                    }),
                  ),
                ),
              ),
            )
          : [tip(tr("Nothing yet."))]),
      );
    const look = () =>
      sky.invoke("history", "find", find.value).then(show, fail);
    find.oninput = look;
    look();
    return [
      toggles(
        tr("History"),
        tr("What you asked and which steps followed"),
        prefs.history,
        attempt((on) => set("history", on)),
      ),
      find,
      list,
      two(
        btn(
          "sec",
          tr("Clear history"),
          quietly(async () => show(await sky.invoke("history", "clear"))),
        ),
      ),
      tip(
        tr(
          "Stays on {computer} for 30 days. Typed text is never kept, only its length.",
          { computer: here() },
        ),
      ),
    ];
  },
  updates() {
    return [
      row("Jarvis " + prefs.version, prefs.updateProgress, ""),
      dailyRow(),
      two(
        btn(
          "sec",
          tr("Check now"),
          quietly(() => sky.invoke("checkUpdates")),
        ),
      ),
    ];
  },
};
globalThis.speechSynthesis?.addEventListener("voiceschanged", () => {
  if (page === "speaking") applyPrefs(prefs);
});
const titles = {
  ai: ["Your AI", "main"],
  models: ["More models", "ai"],
  switch: ["Switch AI", "ai"],
  voice: ["Voice", "main"],
  language: ["Language", "voice"],
  speaking: ["Spoken replies", "voice"],
  microphone: ["Microphone", "voice"],
  mode: ["What it does", "main"],
  ask: ["Ask before", "main"],
  access: ["Access", "main"],
  checks: ["Computer check", "access"],
  shortcut: ["Shortcut", "main"],
  more: ["More", "main"],
  commands: ["What you can say", "more"],
  instructions: ["Instructions", "more"],
  updates: ["Updates", "more"],
  memory: ["Memory", "more"],
  apps: ["Apps", "more"],
  browser: ["Browser Jarvis may open", "more"],
  history: ["History", "more"],
};

let recording,
  recorded = "shortcut";
function stopRecording(action = "cancel") {
  if (!recording) return;
  recording = null;
  window.removeEventListener("keydown", onShortcutKey, true);
  // Leaving the page resumes the old shortcut. A change registers its own.
  if (action === "cancel")
    sky.invoke("shortcut", "cancel", "", recorded).catch(fail);
}
// Electron's names for the keys. It finds a letter or a digit by what the key
// types. Named by its place on a US keyboard, it would be another key on a
// French one.
function keyOf({ code, keyCode }) {
  // An input method can hide what the key types. Its keyboard has the letters
  // where a US one has them.
  const typed =
    keyCode === 229
      ? code.replace(/^(?:Key|Digit)/, "")
      : String.fromCharCode(keyCode);
  if (/^[A-Z0-9]$/.test(typed) && !code.startsWith("Numpad")) return typed;
  if (code === "Space") return "Space";
  if (/^F\d{1,2}$/.test(code)) return code;
  return {
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Enter: "Enter",
    Tab: "Tab",
  }[code];
}
function shortcutHint(retry = false) {
  if (prefs.platform !== "darwin")
    return tr("Use Ctrl or Alt with another key.");
  return retry
    ? tr("Hold Control, Option or Command and press another key with it.")
    : tr("Use Control, Option or Command with another key.");
}
async function onShortcutKey(event) {
  event.preventDefault();
  event.stopPropagation();
  if (event.code === "Escape") return go("shortcut");
  const key = keyOf(event);
  if (!key || event.repeat) return;
  const held = [
    event.metaKey && (prefs.platform === "darwin" ? "Command" : "Super"),
    event.ctrlKey && "Control",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
  ].filter(Boolean);
  stopRecording("change");
  const result = await sky
    .invoke("shortcut", "change", [...held, key].join("+"), recorded)
    .catch(() => ({ error: "unsaved" }));
  if (!result?.error) return go("shortcut");
  const owner =
    result.owner === "input"
      ? tr("switching keyboards")
      : result.owner === "system" || !result.owner
        ? ""
        : result.owner;
  let warning;
  if (result.error === "unsuitable") warning = shortcutHint(true);
  else if (result.error === "unsaved") warning = tr("That didn’t work");
  else
    warning = owner
      ? tr("{app} already uses this one. Pick another.", { app: owner })
      : tr("Another app already uses this one. Pick another.");
  draw1(
    "Shortcut",
    "shortcut",
    caps(result.keys || []),
    tip(warning, "warn"),
    two(
      btn(
        "sec",
        recorded === "shortcut" && prefs.shortcutKeys.length
          ? tr("Keep {keys}", { keys: prefs.shortcutKeys.join(" ") })
          : tr("Cancel"),
        () => go("shortcut"),
      ),
      btn("pri", tr("Try again"), () => recordShortcut(recorded)),
    ),
  );
}
async function recordShortcut(which = "shortcut") {
  if (recording) return;
  recorded = which;
  const request = (recording = sky.invoke("shortcut", "record", "", which));
  try {
    await request;
  } catch (error) {
    if (recording !== request) return;
    recording = null;
    return fail(error);
  }
  // Back or Close may already have cancelled this particular recording.
  if (recording !== request) return;
  const box = caps([], "rec");
  box.append(tr("Press the keys you want"));
  draw1(
    "Shortcut",
    "shortcut",
    box,
    tip(shortcutHint()),
    two(btn("sec", tr("Cancel"), () => go("shortcut"))),
  );
  window.addEventListener("keydown", onShortcutKey, true);
}

// Draw a page under its title. The main page keeps the bar on top instead.
function draw1(title, back, ...nodes) {
  const main = !title;
  panel.classList.toggle("paged", !main);
  $("settings").replaceChildren(
    ...(main
      ? []
      : [
          h(
            ".head",
            null,
            round("", tr("Back"), "back", () => go(back)),
            h(
              "span",
              { role: "heading", "aria-level": "1", tabindex: "-1" },
              tr(title),
            ),
            round("", tr("Close"), "close", closeSettings),
          ),
        ]),
    ...nodes.flat().filter(Boolean),
  );
}
const positions = new Map();
function go(next) {
  navigation++;
  checkError = false;
  stopRecording();
  const settings = $("settings");
  const from = page;
  const [title, back] = titles[next] || [];
  if (back === from) positions.set(from, settings.scrollTop);
  page = next;
  draw1(title, back, pages[next]());
  // Fit the page with or without the command bar before scrollTop is clamped.
  refresh();
  const opener = settings.querySelector(`[data-page="${from}"]`);
  if (opener) {
    opener.focus({ preventScroll: true });
    // scrollIntoView can move the whole document while the native window
    // is growing. Only scroll Settings, keeping the row in the visible area.
    const view = settings.getBoundingClientRect();
    const row = opener.getBoundingClientRect();
    const first = Math.ceil(settings.scrollTop + row.bottom - view.bottom);
    const last = Math.floor(settings.scrollTop + row.top - view.top);
    const saved = positions.get(next) ?? 0;
    settings.scrollTop = Math.min(last, Math.max(first, saved));
    return;
  }
  settings.scrollTop = 0;
  // Start at the search field or the title, so Tab reaches the controls next.
  if (next !== "main")
    settings.querySelector("input.find, [role=heading]").focus();
}
function openSettings(next = "main") {
  if (prefs?.wayland) return;
  stopListening();
  closeSheet();
  positions.clear();
  page = "";
  $("settings").hidden = false;
  go(Object.hasOwn(pages, next) ? next : "main");
}
function closeSettings() {
  navigation++;
  checkResults = [];
  stopRecording();
  $("settings").hidden = true;
  $("settings").replaceChildren();
  panel.classList.remove("paged");
  page = "";
  refresh();
  input.focus();
}
function settingsBack() {
  const back = titles[page]?.[1];
  if (back) go(back);
  else closeSettings();
}
// Draw the open page again when something changed, but keep the place, what
// is being typed and the focused control.
function applyPrefs(next) {
  prefs = next;
  input.lang = prefs.language === "auto" ? "" : prefs.language;
  refresh();
  if (
    !page ||
    recording ||
    [
      "instructions",
      "models",
      "language",
      "memory",
      "history",
      "apps",
    ].includes(page)
  )
    return;
  const top = $("settings").scrollTop;
  const list = () => [...$("settings").querySelectorAll("button, input")];
  const at = list().indexOf(document.activeElement);
  const [title, back] = titles[page] || [];
  draw1(title, back, pages[page]());
  $("settings").scrollTop = top;
  list()[at]?.focus({ preventScroll: true });
}
