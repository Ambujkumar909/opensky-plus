-- Copy the lines you want into ~/.config/hypr/bindings.lua.
-- Change the chords if your keymap already uses them.
o.bind("SUPER + ALT + O", "Open Jarvis", "opensky")
o.bind("SUPER + ALT + ESCAPE", "Stop Jarvis", "opensky --stop")

hl.window_rule({
    name = "opensky-bar",
    match = { title = "^Jarvis$" },
    float = true,
    pin = true,
    move = { "monitor_w * 0.5 - window_w * 0.5", 40 },
})
hl.window_rule({
    name = "opensky-annotations",
    match = { title = "^Jarvis Overlay$" },
    float = true,
    no_focus = true,
    no_initial_focus = true,
    move = { 0, 0 },
    size = { "monitor_w", "monitor_h" },
})
-- They have a round edge of their own, and blur would cover the whole screen.
hl.window_rule({
    name = "opensky-plain",
    match = { title = "^Jarvis( Overlay)?$" },
    border_size = 0,
    no_shadow = true,
    no_blur = true,
})
