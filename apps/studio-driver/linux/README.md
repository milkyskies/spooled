# Studio driver on ceres: the host session

Handoffs 1 and 2 of `docs/specs/control/studio-driver-linux.md`. This folder runs Bambu Studio for the driver under a virtual display on ceres (`systemd/`), and holds the Linux backend's helper (`helper/`). The driver's README, "The Linux backend", describes how the driver uses it.

## Files

- `systemd/spooled-studio-session.service` and `systemd/studio-session.sh`: one private D-Bus session bus at `$XDG_RUNTIME_DIR/spooled-studio/bus`, Xvfb on `:77` at 1920x1080x24, the AT-SPI bus launcher, openbox, and the flatpak Studio. When any one of them exits, the script exits and systemd restarts all of them together after 5 seconds.
- `systemd/studio-session-stop.sh`: the unit's ExecStopPost. It ends only processes in a `app-flatpak-com.bambulab.BambuStudio-*` scope whose DISPLAY is `:77`, in case flatpak moves Studio out of the unit's cgroup. On ceres today Studio stays in the unit's cgroup.
- `systemd/spooled-studio-driver.service`: the driver, with `DISPLAY=:77` and the session's bus address, `EnvironmentFile=~/.config/spooled-studio-driver/env` (0600). It restarts on its own and does not stop when the session restarts. **Not installed or enabled until handoff 2.**
- `systemd/install.sh`: copies the scripts to `~/.local/lib/spooled-studio/`, writes the units to `~/.config/systemd/user/` with `__APP__` set to this checkout's `apps/studio-driver`, masks Studio's flatpak updates, and enables and starts the session. `install.sh --driver` also makes the helper's venv and installs, enables and starts the driver unit.
- `helper/studio_desktop.py`: the driver's helper, one long-running process spoken to over JSON lines. AT-SPI through the system's `python3-gi`, input through xdotool, one-window screenshots through `xwd -id`, text through RapidOCR. `helper/ax_tree.py` writes the AT-SPI tree in cua-driver's format; run as a script it converts a saved dump.
- `helper/pyproject.toml` and `helper/uv.lock`: RapidOCR 3.10.0 and ONNX Runtime 1.32.0, in a venv made with `--system-site-packages` so it also sees `python3-gi` and Pillow.
- `tools/atspi-dump.py`: dumps Studio's AT-SPI tree as JSON (role, name, description, states, actions, screen extents). It never reads the text of editable fields.
- `tools/window-png.py`: turns `xwd -id <window>` into a PNG. It reads one window only, never the root window.

## Install

```sh
apps/studio-driver/linux/systemd/install.sh
systemctl --user status spooled-studio-session
journalctl --user -u spooled-studio-session -f
```

Linger is on for onesc, so the user manager and the session start at boot with no one logged in.

## The helper's venv

```sh
cd apps/studio-driver/linux/helper
uv venv --python /usr/bin/python3 --system-site-packages .venv
uv sync --frozen
```

RapidOCR's models ship inside its wheel, so nothing downloads at run time. The driver runs `.venv/bin/python -I studio_desktop.py` with `DISPLAY` from `STUDIO_DISPLAY` and the unit's `DBUS_SESSION_BUS_ADDRESS`.

## Working on the session by hand

```sh
export DISPLAY=:77 DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/spooled-studio/bus
xprop -root _NET_CLIENT_LIST                # top-level windows
xwininfo -id <window>                        # true position and size
xwd -id <window> | /usr/bin/python3 -I apps/studio-driver/linux/tools/window-png.py out.png
/usr/bin/python3 -I apps/studio-driver/linux/tools/atspi-dump.py Untitled > tree.json
```

Use `/usr/bin/python3`: `python3-gi` is a system package, and the linuxbrew `python3` earlier on PATH does not have it.

## Sign-in (onesc only)

An agent may open the Login window: Home, then the painted "Login/Register" at window point (112, 116) of the main window, which is not in AT-SPI. onesc then signs in himself. No agent types, reads or stores the login.

On ceres, with the Login window's id from `xprop -root _NET_CLIENT_LIST` (the window titled "Login"):

```sh
x11vnc -display :77 -id <Login window id> -localhost -once -rfbport 5977 -nopw
```

From onesc's machine:

```sh
ssh -N -L 5977:localhost:5977 onesc@ceres
```

then a VNC viewer on `localhost:5977`. `-localhost` keeps x11vnc off the LAN and the tailnet, and `-once` ends it when the viewer disconnects. The window id changes each time Studio restarts. Studio keeps the session in `~/.var/app/com.bambulab.BambuStudio/config/BambuStudio/`.

## Found on ceres, 2026-12-04

- The private bus starts portals and gvfsd on demand. Without `GVFS_DISABLE_FUSE=1`, its gvfsd-fuse mounted `$XDG_RUNTIME_DIR/gvfs`, which belongs to onesc's own session. The script sets it. Studio runs with `--no-documents-portal` for the same reason (`$XDG_RUNTIME_DIR/doc`).
- `xdotool getwindowgeometry` gives the main window at y 184; `xwininfo` and AT-SPI give y 162, which is right. `xdotool mousemove --window <id> x y` uses the right origin. Take positions from `xwininfo` or AT-SPI, not from `getwindowgeometry`.
- libatspi prints `Unable to open bus connection: ... /run/user/1000/at-spi2-XXXX/socket`. That is Studio's peer-to-peer socket inside the flatpak sandbox. libatspi falls back to the AT-SPI bus and the tree reads in full.
- Studio's process name is `bambustu_main` (`pgrep -x bambu-studio` finds nothing).
- "Login/Register" on Home is painted and not in AT-SPI. The Login window is a webview whose tree has no form fields.
- On the Device tab with no printer, Stop is a push button with description "Stop" and a click action. Pause has no node with name or description "Pause" while it is greyed out. Check again signed in with talos idle and printing.
- The Network Plug-in was already installed by the 2026-12-03 probe (`installed_networking = 1`, `libbambu_networking.so` in `plugins/`), so Studio did not ask for it.

## Found while building the backend, 2026-12-04

- Studio's main window has a 24-bit visual and its webview windows (Login) a 32-bit one; the helper reads both from `xwd`.
- `xdotool windowraise` does not restack a client window under openbox, so the helper activates a window before its screenshot. The Login window is a modal transient of the main window (`_NET_WM_STATE_MODAL`), and openbox keeps it on top and focused while it is open.
- RapidOCR reads the Linux windows at scale 1 in about half a second, and the first read takes about 1.5 seconds more to load the models. On the signed-out Device page it reads "> No printer" above "Status", and a one-letter icon ("L") between them, so the printer reader skips single characters and "No printer".
- "Open Project" on the Home page is drawn text at window point (852, 124) when the window is 1198 by 773, where the 2026-12-03 probe clicked. `fixtures/linux/home-signed-in.png` is the Home page after onesc signed in, taken read-only.

## Found in the live checks, 2026-12-04 (handoff 3)

- The driver unit runs from this checkout and listens on 172.18.0.1:4630 only; 127.0.0.1 and the tailnet address refuse. A container on `dokploy-network` reaches it, so the ufw rule is in place.
- On a signed-in idle Device page Pause and Stop carry their descriptions; the AMS slots, Load and Unload are painted and not in AT-SPI. `fixtures/linux/device-idle.*`.
- The Camera panel on Linux shows a still with a play button ("Non-live image. Captured at ...") and does not play by itself, so `/health` reads `camera: unknown` and presses nothing there.
- Studio killed by hand: the session unit started a new bus, Xvfb and Studio 12 seconds later, and Studio stayed signed in. The driver's helper, started before, kept the old AT-SPI bus and answered "no Studio" for good. The driver now replaces a helper that finds no Studio; with that, `/health` was healthy again 15 seconds after the kill. One `/health` in between answered `DriverCrashed` ("the desktop helper exited before it answered") while the new bus came up.
- The first `/health` after Studio came back read the printer as "tos": the page was still painting. The reads after it gave "talos".
- With Studio gone `/health` answers 200 with `studio: "missing"` and `failure: null`, as the README's HTTP contract says; it is the commands that answer 503.

## Found on the print of 2026-12-05

- Studio's Send print job dialog was mapped (`xwd -id` read it) but the helper's `windows` op did not report it on screen, and it stayed black until it was activated and the pointer moved into it. The helper's `named` op finds it with `xdotool search --name`, `reveal` activates it and moves the pointer to (10, 10) in it, and `screenshot`, `reveal` and `close_box` take an id outside `_NET_CLIENT_LIST` when `xwininfo` reports it viewable. Whether the next print shows it with `listed: false` or `hidden: true` is still to record (live step L1 of `docs/send-dialog-black.md`).
- Escape does not close that dialog. ceres's xdotool has no `windowquit`; `windowclose` destroys the window and `windowkill` kills Studio, so the helper uses neither. `close_box` clicks the title bar's close box at root `(x + width − round(top / 2), y − round(top / 2))` from `xwininfo` and the third value of `_NET_FRAME_EXTENTS`, which gave (1299, 207) on 2026-12-05 (`helper/window_frame.py`).
