// The Settings window: Freefall's seven groups on the left, and in each the
// same pages that the bar shows one at a time.
const lab = (text) => h("h2", null, tr(text));
const switches = (name, title, detail) =>
  toggles(
    tr(title),
    detail && tr(detail),
    prefs[name],
    attempt((on) => set(name, on)),
  );
const keysRow = (which, title, keys, detail) =>
  row(
    tr(title),
    detail && tr(detail),
    h(
      "span.keyrow",
      null,
      keys.length
        ? h("kbd", null, keys.join(" "))
        : h("span", null, tr("Not set")),
      btn("sec", tr("Change"), () => recordShortcut(which)),
      which !== "shortcut" &&
        keys.length > 0 &&
        btn(
          "sec",
          tr("Clear"),
          quietly(() => sky.invoke("shortcut", "clear", "", which)),
        ),
    ),
  );
const panes = {
  general: ["General", "gear", "gray"],
  voice: ["Voice", "mic", "primary"],
  ai: ["Models", "chip", "sky"],
  safety: ["Safety", "shield", "warn"],
  shortcut: ["Shortcuts", "keys", "gray"],
  privacy: ["Privacy", "lock", "ok"],
  about: ["About", "info", "gray"],
};
// The same service with another model, such as a quicker one.
function checkerModels() {
  const list = (serviceFor(prefs.provider)?.models || []).filter(
    (model) => !model.live && model.connection === prefs.provider,
  );
  return (
    list.length > 1 &&
    choices(
      tr("Model for the second check"),
      [
        { value: "", title: tr("The same as your AI"), badge: tr("Suggested") },
        ...list.map(({ id, name }) => ({ value: id, title: name })),
      ],
      prefs.checkModel,
      attempt((model) => set("checkModel", model)),
    )
  );
}
// Speech models to add. The names, notes and order are Freefall's.
const speechModels = {
  parakeet: [
    "Parakeet v3",
    "Recommended. Accurate and quick, 25 European languages.",
  ],
  canary: [
    "Canary 180M Flash",
    "Fastest, but misses more words. English, French, German or Spanish.",
  ],
  small: ["Whisper Small", "Smallest, 99 languages. Weak on single words."],
  turbo: [
    "Whisper Turbo",
    "Accurate, 99 languages. Slow without a recent computer.",
  ],
};
const speechNote = (phase) =>
  ({
    space: tr("There isn’t enough free space for it."),
    certificate: tr(
      "Jarvis couldn’t verify the server’s certificate. Check this computer’s clock, or ask whoever runs your network.",
    ),
  })[phase] ||
  tr(
    "The download stopped. What’s here is kept. Check your internet connection, then carry on.",
  );
function speechRow({ id, phase, done, total }, busy) {
  const [name, note] = speechModels[id];
  const act = (action) => quietly(() => sky.invoke("ears", action, id));
  const mb = (bytes) => Math.round(bytes / 1e6);
  const waits = busy && phase !== "getting";
  return row(
    name,
    ["missing", "getting", "ready"].includes(phase)
      ? tr(note)
      : speechNote(phase),
    h(
      "span.keyrow",
      null,
      h(
        "span",
        null,
        phase === "getting"
          ? tr("{done} of {total} MB", { done: mb(done), total: mb(total) })
          : phase === "ready" && prefs.speechModel === id
            ? tr("In use")
            : mb(total) + " MB",
      ),
      phase === "getting"
        ? btn("sec", tr("Cancel"), act("cancel"))
        : phase === "ready"
          ? btn("sec", tr("Remove"), act("remove"))
          : btn("sec", tr("Download"), act("install"), { disabled: waits }),
    ),
  );
}
function speechRows() {
  const { ears = [] } = prefs;
  if (!ears.length) return [];
  const here = ears.filter(({ phase }) => phase === "ready");
  return [
    lab("Speech recognition"),
    here.length > 0 &&
      choices(
        tr("Understand speech with"),
        [
          { value: "", title: tr("The one that comes with Jarvis") },
          ...here.map(({ id }) => ({ value: id, title: speechModels[id][0] })),
        ],
        here.some(({ id }) => id === prefs.speechModel)
          ? prefs.speechModel
          : "",
        attempt((id) => set("speechModel", id)),
      ),
    ...ears.map((model) =>
      speechRow(
        model,
        ears.some(({ phase }) => phase === "getting"),
      ),
    ),
    tip(
      tr(
        "Downloads come from Hugging Face. Your voice stays on this computer. A model that doesn’t know your language is left out for the one that comes with Jarvis.",
      ),
    ),
  ];
}
const barPages = { ...pages };
Object.assign(pages, {
  general() {
    return [
      lab("Behaviour"),
      ...barPages.mode(),
      prefs.canBuddy &&
        switches(
          "buddy",
          "Show the buddy",
          "A small helper beside your pointer",
        ),
      prefs.canBuddy && switches("buddyFollows", "Follow my cursor when idle"),
      lab("Drawing on screen"),
      switches(
        "draws",
        "Let Jarvis draw on my screen",
        "Boxes, arrows, numbers and notes. Esc clears them.",
      ),
      switches(
        "drawingsSeen",
        "Let the AI see its drawings",
        "On: it can check where it drew.",
      ),
      row(
        tr("Pointer speed"),
        "",
        segments(
          tr("Pointer speed"),
          [
            ["slow", tr("Slow")],
            ["normal", tr("Normal")],
            ["fast", tr("Fast")],
          ],
          prefs.pointerPace,
          attempt((pace) => set("pointerPace", pace)),
        ),
      ),
      lab("Startup"),
      showRow(),
      loginRow(),
      prefs.packaged && dailyRow(),
      lab("Setup"),
      section("commands", tr("What you can say"), ""),
      section("instructions", tr("Instructions"), ""),
      ...screenRows(),
      opens(tr("Set up again"), "", () =>
        sky.invoke("openSetup", "welcome").catch(fail),
      ),
    ];
  },
  voice() {
    return [
      // Two of its rows open pages that follow right here.
      ...barPages
        .voice()
        .filter(
          (node) => !["microphone", "speaking"].includes(node?.dataset?.page),
        ),
      prefs.voice && lab("Microphone"),
      prefs.voice && barPages.microphone(),
      ...(prefs.voice ? speechRows() : []),
      lab("Spoken replies"),
      ...barPages.speaking(),
    ].flat();
  },
  safety() {
    return [
      ...barPages.ask(),
      lab("Second check"),
      ...(prefs.canSecondCheck
        ? [
            switches(
              "secondCheck",
              "Let an AI check steps that don’t ask",
              "It sees the screen and the step, and can only add a question. This takes a moment and costs a little more.",
            ),
            prefs.secondCheck && checkerModels(),
          ]
        : [tip(tr("Not with this AI. Choose one with an API key."))]),
      lab("Stopping"),
      row(tr("Stop"), "", tr("Esc, always on")),
      toleranceRow(),
    ];
  },
  shortcut() {
    if (prefs.shortcutFixed) return barPages.shortcut();
    return [
      lab("Keys"),
      keysRow(
        "shortcut",
        "Talk",
        prefs.shortcutKeys,
        "Hold to talk. A short press opens and hides Jarvis.",
      ),
      keysRow("boxShortcut", "Open the command box", prefs.boxKeys),
      row(tr("Stop everything"), "", h("kbd", null, "Esc")),
      keysRow("stopShortcut", "Also stop with", prefs.stopKeys),
      row(
        tr("Yes and no"),
        "",
        h(
          "span.keyrow",
          null,
          h("kbd", null, tr("Enter")),
          h("kbd", null, "Esc"),
        ),
      ),
      tip(tr("Esc always stops everything. That can’t be changed.")),
      warned && tip(warned, "warn"),
    ];
  },
  privacy() {
    return [
      lab("What the AI sees"),
      ...sharingRows(),
      lab("Other programs"),
      switches(
        "outside",
        "Let other programs use Jarvis",
        "Claude Code, Codex, Cursor and others can ask for tasks and see your screen. Jarvis still asks you first.",
      ),
      prefs.outside &&
        opens(
          tr("Copy the setup"),
          tr("Paste it into the other program’s MCP settings."),
          () => sky.invoke("box", "connect").catch(fail),
        ),
      lab("Memory"),
      ...barPages.memory(),
      lab("History"),
      switches("history", "History", "What you asked and which steps followed"),
      opens(tr("Open history"), "", () =>
        sky.invoke("box", "history").catch(fail),
      ),
      lab("Access"),
      ...barPages.access(),
    ];
  },
  about() {
    return [
      h(
        ".who",
        null,
        h("img", { src: "../assets/icon.svg", alt: "" }),
        h(
          "div",
          null,
          h("b", null, "Jarvis"),
          tr("Version {version}", { version: prefs.version }),
        ),
      ),
      ...barPages.updates().slice(1),
      opens(
        tr("Copy a report"),
        tr("Versions and settings, for a bug report"),
        () => sky.invoke("box", "about").catch(fail),
      ),
      tip(
        tr(
          "Built on Opensky and Freefall, both under the MIT License. Their notices are in NOTICE.md.",
        ),
      ),
    ];
  },
});
for (const [name, [title]] of Object.entries(panes)) titles[name] = [title];
for (const name of ["commands", "instructions"])
  titles[name] = [titles[name][0], "general"];
titles.main = titles.general;
pages.main = pages.general;
// Shortcuts are recorded on their barPages page, for the bar too. Here a refused one
// is said under the list.
let warned = "";

const paneOf = (name) => {
  while (!panes[name] && titles[name]?.[1]) name = titles[name][1];
  return panes[name] ? name : "general";
};
const side = $("side");
const goHere = go;
go = (name) => {
  if (page !== name) warned = "";
  goHere(name === "main" || !pages[name] ? "general" : name);
  const now = paneOf(page);
  for (const node of side.children)
    node.setAttribute("aria-current", String(node.dataset.pane === now));
  panel.classList.toggle("sub", !panes[page]);
};
function drawSide() {
  side.replaceChildren(
    ...Object.entries(panes).map(([name, [title, picture, color]]) =>
      h(
        "button",
        { "data-pane": name, onclick: () => go(name) },
        h("i." + color, null, draw(picture)),
        tr(title),
      ),
    ),
  );
}
sky.on("ui", (name, data) => {
  if (name === "prefs") applyPrefs(data);
  if (name === "open") go(data);
});
sky
  .invoke("settings")
  .then((saved) => {
    setPlatform(saved.platform);
    setUiLanguage(saved.locale);
    document.title = tr("Jarvis Settings");
    prefs = saved;
    drawSide();
    go(new URLSearchParams(location.search).get("page") || "general");
  })
  .catch(fail);
