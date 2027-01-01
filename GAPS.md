# Freefall's features, and where each stands here

Compared from code: Freefall 0.4.0 (its Mac app and its engine, commit `e2644207`) against Opensky 0.9.19, the base of this app. **Seen** means read in Freefall's source. **Inferred** means the source points to it, but nobody here ran it on a Mac. The aim is a full match, screens and settings included, on Windows and Mac. Its MIT licence allows that with its notice kept. Three things stay different: this app has its own name, icon and logo, its own look, and where it is already safer than Freefall, it stays safer.

State: **there** (Opensky already had it), **built** (added here, with tests), **partial**, **missing**, **left out** (with the reason).

## Control and safety

| Freefall                                                                         | Evidence | State | Notes                                                                                                                                      |
| -------------------------------------------------------------------------------- | -------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Escape stops everything                                                          | seen     | there | One press here, two in Freefall                                                                                                            |
| Asks before paying, sending, deleting                                            | seen     | there | Decided on this computer, not by the AI                                                                                                    |
| Asks before Accept, Agree and similar                                            | seen     | built | In 16 languages, also for Return and Space                                                                                                 |
| With questions off, still asks for payments, terms, sign-ins, passwords, closing | seen     | built |                                                                                                                                            |
| Asks before typing into a password box                                           | seen     | built | When the app says that it is one                                                                                                           |
| Dry run: shows each step, does nothing                                           | seen     | built | Practice mode                                                                                                                              |
| Guide: only points and explains                                                  | seen     | built |                                                                                                                                            |
| Refuses dangerous terminal text                                                  | seen     | built | In a terminal, the Run box or an app without a name. Elsewhere it asks                                                                     |
| Restart, shut down and sign out need care                                        | seen     | built | They always ask                                                                                                                            |
| Password managers never appear in a picture                                      | seen     | built | Windows and Mac. Not yet seen on a real one                                                                                                |
| Share one app only                                                               | seen     | there | “One window”                                                                                                                               |
| Its own windows stay out of pictures                                             | seen     | there |                                                                                                                                            |
| Countdown on questions                                                           | seen     | built | 1 to 10 seconds. No answer means no. The pointer on the question stops the clock. It starts at 10 seconds, not 3, so there is time to read |
| Speed: careful to fast                                                           | seen     | built | Three steps                                                                                                                                |
| Moving the mouse takes over                                                      | seen     | there | With the same three tolerances on Linux. On Windows and Mac the pointer isn’t moved for long, and any press takes over                     |

## Doing things

| Freefall                                          | Evidence | State | Notes                                                                                                       |
| ------------------------------------------------- | -------- | ----- | ----------------------------------------------------------------------------------------------------------- |
| Click, type, press, scroll, open apps, copy, wait | seen     | there |                                                                                                             |
| Drag                                              | seen     | built | Windows, Mac and Linux with X11. Not yet tried on a real Windows PC or Mac                                  |
| Open a website or a mail draft                    | seen     | built | Public https sites only. A draft is never sent                                                              |
| Box, line, label on screen                        | seen     | there |                                                                                                             |
| Arrow, circle, numbered step                      | seen     | built | Practice mode numbers its steps                                                                             |
| Free pen, marker, text cards, erase               | seen     | built | Two pages share the screen: the bar and a clear sheet to draw on                                            |
| Instant phrases without an AI                     | seen     | built | Pages, “again”, “switch to Chrome”, “click Search”, undo, and browser keys only while a browser is in front |
| A list of tasks in one request                    | seen     | built | Headings, checklists and “keep going if one fails” too. Shift+Enter starts the next line                    |

## Talking

| Freefall                                  | Evidence | State | Notes                                                                                                                                 |
| ----------------------------------------- | -------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Speak a request, on-device speech to text | seen     | there |                                                                                                                                       |
| Live spoken conversation                  | seen     | there | Needs a paid live model                                                                                                               |
| Spoken replies                            | seen     | built | With the system’s own offline voices, or OpenAI’s if you turn it on. Not tried with a real OpenAI key                                 |
| Hold a key to talk                        | seen     | built | Not yet tried on a real Windows PC or Mac                                                                                             |
| Four on-device speech models              | seen     | built | Parakeet, Canary, Whisper Small and Turbo. Parakeet and Canary were run on real speech. On Windows, Jarvis listens with TinyASR first |
| Pick a microphone                         | seen     | built | The system’s own takes over if it’s unplugged                                                                                         |
| Many languages                            | seen     | there |                                                                                                                                       |

## Remembering

| Freefall                                   | Evidence | State | Notes                                |
| ------------------------------------------ | -------- | ----- | ------------------------------------ |
| Custom instructions                        | seen     | there |                                      |
| Memory: “remember that…”                   | seen     | built | Only the person’s own words are kept |
| Notes for one app                          | seen     | built |                                      |
| History, search, copy, replay as a dry run | seen     | built |                                      |

## Models and other programs

| Freefall                               | Evidence | State    | Notes                                                                                                                                                                                     |
| -------------------------------------- | -------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT plan, OpenAI key, local models | seen     | there    |                                                                                                                                                                                           |
| Anthropic key, directly                | seen     | built    | Not tried with a real key yet                                                                                                                                                             |
| Other programs can use it (MCP server) | seen     | built    | Off at first. They can’t loosen the mode, and risky steps still ask                                                                                                                       |
| Command line tools                     | seen     | partial  | `doctor`, `replay`, `bench`, `speech-model` and `mcp`. Not `notes`, `models`, `serve` and `update`: Settings has the first two, and Jarvis is one program, so there is no server to start |
| Buddy beside the pointer               | seen     | built    | It shows the state and has no buttons of its own                                                                                                                                          |
| Second model that judges risk          | seen     | built    | It can only add questions. Not tried with a real key                                                                                                                                      |
| First run: what is sent, and to whom   | seen     | built    | Nothing goes to an AI before “I understand”. Drive asks once too                                                                                                                          |
| Benchmarks                             | seen     | partial  | Pictures and saved runs. Not the paid live-model comparison                                                                                                                               |
| Engine address and start settings      | seen     | left out | Jarvis is one program. A server of your own can be set as the AI                                                                                                                          |

## Where it differs on purpose

- One press of Esc stops everything. Freefall needs two.
- The countdown on a question starts at 10 seconds, not 3.
- Every Accept, Agree and Allow button asks, whatever the settings.
- The history shows four times for each step (look, think, act, wait), not six.
- Private mode is “One window”: pick the window itself, not an app from a list.
- It never opens a browser or a website that you didn't ask for, unless you choose one in Settings. A missing app is never replaced by its site.
- “Done” needs words on the screen that show it. Without them, Jarvis says “Not confirmed”.
- There is no Demo model. Instant phrases work without an AI.
- Updates never replace this app by themselves.

## What can't be promised

- Mac behaviour needs a person with an Apple silicon Mac. Windows behaviour needs a real Windows PC. Tests here run on Linux with simulated parts.
- How well a task goes depends on the AI model that you connect.
