# Linux fixtures (ceres, Studio 2.9.2 flatpak, Xvfb :77)

Taken 2026-12-04 before sign-in, with `linux/tools/atspi-dump.py` and `xwd -id` through `linux/tools/window-png.py`. Each PNG is one window, never the whole screen.

- `home-signed-out.*`: the main window ("Untitled") on Home, not signed in.
- `device-signed-out.*`: the main window on the Device tab, no printer. Stop is in AT-SPI by description; Pause is not while greyed out.
- `login-signed-out.*`: the Login window right after Login/Register, nothing typed.
- `windows-signed-out.json`: top-level windows at that moment (id, title, position from `xwininfo`, size).

`*.atspi.json` is the raw AT-SPI dump: a list of apps, each with its windows as nested nodes `{role, name, description, states, extents: [x, y, w, h] on screen, actions, text, children}`. Extents of `-2147483648` mean the node is not on screen. Still to take after sign-in: the Device page with talos idle and printing.
