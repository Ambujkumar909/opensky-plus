# Freefall's features, and where each stands here

Compared from code: Freefall 0.4.0 (its Mac app and its engine, commit `e2644207`) against Opensky 0.9.19, the base of this app. **Seen** means read in Freefall's source. **Inferred** means the source points to it, but nobody here ran it on a Mac. The aim is a full match, screens and settings included, on Windows and Mac. Its MIT licence allows that with its notice kept. Two things stay different: this app has its own name, icon and logo, and where it is already safer than Freefall, it stays safer.

State: **there** (Opensky already had it), **built** (added here, with tests), **partial**, **missing**, **left out** (with the reason).

## Control and safety

| Freefall | Evidence | State | Notes |
| --- | --- | --- | --- |
| Escape stops everything | seen | there | One press here, two in Freefall |
| Asks before paying, sending, deleting | seen | there | Decided on this computer, not by the AI |
| Asks before Accept, Agree and similar | seen | built | In 16 languages, also for Return and Space |
| With questions off, still asks for payments, terms, sign-ins, passwords, closing | seen | built | |
| Asks before typing into a password box | seen | built | When the app says that it is one |
| Dry run: shows each step, does nothing | seen | built | Practice mode |
| Guide: only points and explains | seen | built | |
| Refuses dangerous terminal text | seen | built | In a terminal, the Run box or an app without a name. Elsewhere it asks |
| Restart, shut down and sign out need care | seen | built | They always ask |
| Password managers never appear in a picture | seen | built | Windows and Mac. Not yet seen on a real one |
| Share one app only | seen | there | “One window” |
| Its own windows stay out of pictures | seen | there | |
| Countdown before acting | seen | missing | |
| Speed: careful to fast | seen | built | Three steps |
| Moving the mouse takes over | seen | missing | |

## Doing things

| Freefall | Evidence | State | Notes |
| --- | --- | --- | --- |
| Click, type, press, scroll, open apps, copy, wait | seen | there | |
| Drag | seen | built | Windows, Mac and Linux with X11. Not yet tried on a real Windows PC or Mac |
| Open a website or a mail draft | seen | built | Public https sites only. A draft is never sent |
| Box, line, label on screen | seen | there | |
| Arrow, circle, numbered step | seen | built | Practice mode numbers its steps |
| Free pen, marker, text cards, erase | seen | left out | The marks above cover pointing something out. More shapes only give the AI more to get wrong |

## Talking

| Freefall | Evidence | State | Notes |
| --- | --- | --- | --- |
| Speak a request, on-device speech to text | seen | there | |
| Live spoken conversation | seen | there | Needs a paid live model |
| Spoken replies | seen | built | With the system's own offline voices. Freefall can also use a paid cloud voice, which is left out |
| Pick a microphone | seen | missing | |
| Many languages | seen | there | |

## Remembering

| Freefall | Evidence | State | Notes |
| --- | --- | --- | --- |
| Custom instructions | seen | there | |
| Memory: “remember that…” | seen | built | Only the person’s own words are kept |
| Notes for one app | seen | built | |
| History, search, copy, replay as a dry run | seen | built | |

## Models and other programs

| Freefall | Evidence | State | Notes |
| --- | --- | --- | --- |
| ChatGPT plan, OpenAI key, local models | seen | there | |
| Anthropic key, directly | seen | missing | |
| Other programs can use it (MCP server) | seen | missing | |
| Buddy beside the pointer | seen | partial | The pointer and the bar show the state |
| Second model that judges risk | seen | left out | This app judges with local rules, which text on a page can't talk round |
| Extra speech models, engine and server settings, benchmarks | seen | left out | Whisper and the engine are built in, so there is nothing to set |

## What can't be promised

- Mac behaviour needs a person with an Apple silicon Mac. Windows behaviour needs a real Windows PC. Tests here run on Linux with simulated parts.
- How well a task goes depends on the AI model that you connect.
