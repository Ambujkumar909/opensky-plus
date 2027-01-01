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
  general: ["General", "gear"],
  voice: ["Voice", "mic"],
  ai: ["Models", "chip"],
  safety: ["Safety", "shield"],
  shortcut: ["Shortcuts", "keys"],
  privacy: ["Privacy", "lock"],
  about: ["About", "info"],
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
    (here.length > 0 || prefs.tinyasr) &&
      choices(
        tr("Understand speech with"),
        [
          ...(prefs.tinyasr
            ? [
                {
                  value: "",
                  title: "TinyASR",
                  detail: tr(
                    "English, Hindi and the two mixed. Whisper takes over for other languages, and if TinyASR fails.",
                  ),
                },
                {
                  value: "whisper",
                  title: "Whisper",
                  detail: tr("99 languages"),
                },
              ]
            : [{ value: "", title: tr("The one that comes with Jarvis") }]),
          ...here.map(({ id }) => ({ value: id, title: speechModels[id][0] })),
        ],
        prefs.speechModel === "whisper" ||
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
// About thirty commands to try, one after the other. Each says whether it
// worked, how long it took and how often it asked the AI.
let test,
  goesOn = false;
const testing = (...args) =>
  quietly(async () => drawTest(await sky.invoke("everyday", ...args)));
function resultOf({ result }) {
  if (!result) return "";
  const { ok, ms, requests } = result;
  return [
    tr(ok == null ? "Did it work?" : ok ? "Worked" : "Failed"),
    tr("{seconds} s", { seconds: (ms / 1000).toFixed(1) }),
    requests === 0
      ? tr("No AI used")
      : requests && tr("{count} AI requests", { count: requests }),
  ]
    .filter(Boolean)
    .join(" · ");
}
const spokenHow = {
  held: "Hold your talk keys, say this, let go, and have people talk on.",
  pressed: "Press the microphone, say this, and have people talk on after it.",
  aloud: "Press Run, then say this with your talk keys.",
};
function testRow(item) {
  const { id, text, voice, needsPerson, result } = item;
  const run = btn("sec", tr(result ? "Again" : "Run"), testing("run", id), {
    disabled: needsPerson || !!test.running,
    "aria-label": tr("Run “{text}”", { text }),
  });
  const mark = (ok, label) =>
    btn("sec", tr(label), async () => {
      await testing("mark", id, ok)();
      if (goesOn) runNext();
    });
  const asks = result && result.ok == null;
  return row(
    text,
    [
      voice && tr(spokenHow[voice]),
      needsPerson && tr("Needs the name of a person who knows it’s a test."),
      test.running === id ? tr("Working") : resultOf(item),
    ]
      .filter(Boolean)
      .join(" · "),
    h(
      "span.keyrow",
      null,
      ...(asks ? [mark(true, "Yes"), mark(false, "No")] : [run]),
      // It looked in the wrong place, and the person saw it work.
      !asks && result?.ok === false && mark(true, "It worked"),
    ),
    result && !asks && (result.ok ? "ok" : "no"),
  );
}
// Goes on by itself until one needs an answer or somebody's voice.
async function runNext() {
  const next = test.rows.find((r) => !r.result && !r.needsPerson && !r.voice);
  goesOn = !!next && page === "everyday";
  if (!goesOn) return;
  await testing("run", next.id)();
  if (test.rows.find(({ id }) => id === next.id)?.result?.ok != null) runNext();
}
function drawTest(next) {
  test = next;
  if (page !== "everyday") return;
  const { run, total, worked, percent, ms, requests } = test.score;
  const person = h("input.find", {
    placeholder: tr("Name of a person to message"),
    "aria-label": tr("Name of a person to message"),
    maxlength: 60,
    dir: "auto",
  });
  person.value = test.person;
  person.onchange = () => testing("person", person.value)();
  $("test").replaceChildren(
    ...[
      tip(
        run
          ? tr(
              "{worked} of {run} worked ({percent}%). {seconds} s each on average, {requests} AI requests in all. {left} not run yet.",
              {
                worked,
                run,
                percent,
                seconds: (ms / 1000).toFixed(1),
                requests,
                left: total - run,
              },
            )
          : tr("Nothing was run yet, so there is no result."),
      ),
      person,
      two(
        btn("sec", tr("Copy the results"), testing("copy")),
        btn("sec", tr("Start over"), testing("clear")),
        goesOn
          ? btn("pri", tr("Stop"), () => {
              goesOn = false;
              drawTest(test);
            })
          : btn("pri", tr("Run them in order"), runNext, {
              disabled: !!test.running || test.aloud,
            }),
      ),
      toggles(
        tr("Say the commands yourself"),
        tr(
          "Also tests how well Jarvis hears you. The results show what it heard.",
        ),
        test.aloud,
        (on) => testing("aloud", on)(),
      ),
      ...test.rows.map(testRow),
    ].filter(Boolean),
  );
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
      prefs.platform === "win32" &&
        section("apps", tr("Apps"), tr("What Jarvis can open by name")),
      prefs.platform === "win32" &&
        section(
          "browser",
          tr("Browser Jarvis may open"),
          prefs.browser || tr("None, ask me first"),
        ),
      prefs.platform === "win32" &&
        section(
          "everyday",
          tr("Test everyday commands"),
          tr("See how many work on your PC with your AI"),
        ),
      ...screenRows(),
      opens(tr("Set up again"), "", () =>
        sky.invoke("openSetup", "welcome").catch(fail),
      ),
    ];
  },
  everyday() {
    testing()();
    return [
      tip(
        tr(
          "Each command runs for real, in this order, with your AI and its limit. A message goes only to the person you name, and Jarvis still asks before it sends.",
        ),
      ),
      h("div", { id: "test" }),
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
for (const name of ["commands", "instructions", "apps", "browser"])
  titles[name] = [titles[name][0], "general"];
titles.everyday = ["Test everyday commands", "general"];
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
    ...Object.entries(panes).map(([name, [title, picture]]) =>
      h(
        "button",
        { "data-pane": name, onclick: () => go(name) },
        h("i", null, draw(picture)),
        tr(title),
      ),
    ),
  );
}
sky.on("ui", (name, data) => {
  if (name === "prefs") applyPrefs(data);
  if (name === "open") go(data);
  if (name === "everyday" && page === "everyday") drawTest(data);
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
