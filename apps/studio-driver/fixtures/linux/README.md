# Linux fixtures (ceres, Studio 2.9.2 flatpak, Xvfb :77)

Taken 2026-12-04 before sign-in, with `linux/tools/atspi-dump.py` and `xwd -id` through `linux/tools/window-png.py`. Each PNG is one window, never the whole screen.

- `home-signed-out.*`: the main window ("Untitled") on Home, not signed in.
- `device-signed-out.*`: the main window on the Device tab, no printer. Stop is in AT-SPI by description; Pause is not while greyed out.
- `login-signed-out.*`: the Login window right after Login/Register, nothing typed.
- `windows-signed-out.json`: top-level windows at that moment (id, title, position from `xwininfo`, size).

`*.atspi.json` is the raw AT-SPI dump: a list of apps, each with its windows as nested nodes `{role, name, description, states, extents: [x, y, w, h] on screen, actions, text, children}`. Extents of `-2147483648` mean the node is not on screen. - `device-idle.*`: the main window on the Device tab, signed in, talos idle after a finished print, taken 2026-12-04 in handoff 3 after only the Device tab was pressed. Pause and Stop are push buttons described "Pause" and "Stop", disabled. The AMS slots, Load and Unload are not in AT-SPI. The Camera panel shows a still ("Non-live image") with a play button, which reads as camera `unknown`.

Still to take: the Device page while printing.
