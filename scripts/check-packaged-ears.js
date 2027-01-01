// TinyASR from inside the packaged app, in the process that the app uses.
// `electron scripts/check-packaged-ears.js <resources> <a WAV file>`. A library
// that only loads from source would leave Whisper to do its work in silence.
const { app, utilityProcess } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

app.whenReady().then(async () => {
  const [resources, sound] = process.argv.slice(-2);
  const { Ears } = require(path.join(resources, "app.asar/app/ears.js"));
  const ears = new Ears({
    folder: path.join(resources, "none"),
    tinyasr: path.join(resources, "tinyasr"),
    home: () => "en",
    fork: (file, args) => utilityProcess.fork(file, args, { stdio: "inherit" }),
  });
  try {
    const reader = ears.choose("", "auto");
    await reader.start();
    const { signal } = new AbortController();
    const [text] = await reader.hear(fs.readFileSync(sound), "auto", signal);
    console.log("The packaged TinyASR heard: " + text);
    if (!/ask what you can do for your country/i.test(text))
      throw Error("That isn’t what was said.");
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
