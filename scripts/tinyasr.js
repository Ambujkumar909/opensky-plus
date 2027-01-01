// Builds TinyASR, a speech model that people can add, as a library. Git
// verifies the pinned commit. It uses no other Rust packages.
const fs = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { libraryFile } = require("../app/tinyasr");
const {
  run,
  fetchSource,
  needsNoRuntime,
  folder,
  digest,
  os,
  platform,
  ported,
} = require("./native-build");

const source = {
  url: "https://github.com/dkaraush/tinyasr",
  commit: "82df8aaa266baacd80f54f80459028dd24e55b31",
};
function build() {
  // Jarvis is x64 on Windows for ARM too, and this runs inside it.
  if (ported) return;
  if (!os && process.argv[2] !== "--test-linux")
    return console.log("TinyASR is packaged on macOS and Windows only.");
  const output = folder("tinyasr");
  const file = libraryFile();
  const stamp = join(output, ".build");
  const id = digest(JSON.stringify(source) + fs.readFileSync(__filename));
  if (
    [file, "LICENSE"].every((name) => fs.existsSync(join(output, name))) &&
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
build();
