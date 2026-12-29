# Jarvis

A desktop assistant for Windows and Mac. You say or type what you want, and it clicks, types, scrolls and points on your screen. You choose the AI behind it, including one that runs only on your own computer.

**The name can still change** with one command, `node scripts/rename.js Jarvis NewName`. This is an independent project, still in testing.

It is based on [Opensky](https://github.com/saadkamal/opensky) 0.9.19 by Saad Kamal and contributors, with features modelled on [Freefall](https://github.com/walidboulanouar/freefall) by its contributors. Both are MIT licensed, and [NOTICE.md](NOTICE.md) keeps their notices. Jarvis is not affiliated with, endorsed by or supported by Opensky, Freefall or OpenAI.

## What it adds to Opensky

- **Safer clicks.** Accept, Agree, sign-ins, passwords and closing things always ask first, in 16 languages.
- **Password managers stay hidden.** Their windows are black in every picture.
- **No dangerous commands.** It refuses to wipe a disk or run a script straight from the internet.
- **Practice mode.** Shows each step on screen and does nothing. **Guide mode** only points.
- **Spoken replies.** Read aloud by a voice on your own computer. Off until you turn it on.
- **Speed.** Careful, Normal or Fast.

[GAPS.md](GAPS.md) lists every feature of Freefall's Mac app and where it stands here.

## Run it

You need [Node.js 24](https://nodejs.org) and, on Windows, nothing else.

```bash
git clone https://github.com/Ambujkumar909/opensky-plus
cd opensky-plus
node scripts/check-lockfile.js
npm ci --ignore-scripts
npm start
```

Speech recognition on your computer needs one more build step, `npm run whisper`, which takes a C++ compiler.

## Stay safe

It can control your mouse and keyboard, and it sends your request and a picture of your screen to the AI you pick. Keep banking, passwords and confidential files closed while it runs. Press **Esc** to stop it at any time. [SECURITY.md](SECURITY.md) says exactly what leaves your computer.

It never updates itself. A daily check for new versions is off until you turn it on.

## Read more

- [What every part does, and its rules](PRODUCT.md)
- [Commands that work without an AI](docs/commands.md)
- [Private AI on your own computer](docs/local.md)
- [Command line](docs/cli.md) and [Linux](docs/linux.md)

## Licence

[MIT](LICENSE). The notices of the projects it is based on are in [NOTICE.md](NOTICE.md).
