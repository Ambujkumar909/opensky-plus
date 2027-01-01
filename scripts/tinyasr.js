// Builds TinyASR as a library for the installer and fetches its models. Git
// verifies the pinned commit and each model has to match its SHA-256. It uses
// no other Rust packages.
const fs = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { download } = require("../app/download");
const { libraryFile, models, complete } = require("../app/tinyasr");
const {
  run,
  fetchSource,
  needsNoRuntime,
  folder,
  digest,
  platform,
  ported,
} = require("./native-build");

const source = {
  url: "https://github.com/dkaraush/tinyasr",
  commit: "82df8aaa266baacd80f54f80459028dd24e55b31",
};
async function build() {
  // Jarvis is x64 on Windows for ARM too, and this runs inside it.
  if (ported) return;
  if (platform !== "win32" && process.argv[2] !== "--test-linux")
    return console.log("TinyASR is packaged on Windows only.");
  const output = folder("tinyasr");
  const file = libraryFile();
  // A file gets its name only once its checksum matches.
  for (const model of models) await download(model, join(output, model.name));
  const stamp = join(output, ".build");
  const id = digest(JSON.stringify(source) + fs.readFileSync(__filename));
  if (
    complete(output) &&
    fs.existsSync(stamp) &&
    fs.readFileSync(stamp, "utf8") === id
  )
    return console.log("TinyASR is up to date in " + output);
  const work = fs.mkdtempSync(join(tmpdir(), "jarvis-build-"));
  try {
    const checkout = fetchSource(source, work);
    run(
      "cargo",
      [
        ...["rustc", "--release", "--offline"],
        ...["--features", "c-api", "--crate-type", "cdylib"],
        // A clean Windows install has no Visual C++ runtime, so link it in.
        ...(platform === "win32"
          ? ["--", "-C", "target-feature=+crt-static"]
          : []),
      ],
      checkout,
    );
    const built = join(checkout, "target", "release", file);
    if (platform === "win32") needsNoRuntime(built, file);
    fs.copyFileSync(built, join(output, file));
    fs.copyFileSync(join(checkout, "LICENSE"), join(output, "LICENSE"));
    fs.writeFileSync(stamp, id);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log("TinyASR built in " + output);
}
build().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
