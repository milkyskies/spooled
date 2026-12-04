# Studio driver on ceres: the host session

Handoff 1 of `docs/specs/control/studio-driver-linux.md`. This folder runs Bambu Studio for the driver under a virtual display on ceres. The Linux backend (handoff 2) is not here yet.

## Files

- `systemd/spooled-studio-session.service` and `systemd/studio-session.sh`: one private D-Bus session bus at `$XDG_RUNTIME_DIR/spooled-studio/bus`, Xvfb on `:77` at 1920x1080x24, the AT-SPI bus launcher, openbox, and the flatpak Studio. When any one of them exits, the script exits and systemd restarts all of them together after 5 seconds.
- `systemd/studio-session-stop.sh`: the unit's ExecStopPost. It ends only processes in a `app-flatpak-com.bambulab.BambuStudio-*` scope whose DISPLAY is `:77`, in case flatpak moves Studio out of the unit's cgroup. On ceres today Studio stays in the unit's cgroup.
- `systemd/spooled-studio-driver.service`: the driver, with `DISPLAY=:77` and the session's bus address, `EnvironmentFile=~/.config/spooled-studio-driver/env` (0600). It restarts on its own and does not stop when the session restarts. **Not installed or enabled until handoff 2.**
- `systemd/install.sh`: copies the scripts to `~/.local/lib/spooled-studio/`, writes the units to `~/.config/systemd/user/` with `__APP__` set to this checkout's `apps/studio-driver`, masks Studio's flatpak updates, and enables and starts the session. `install.sh --driver` also installs, enables and starts the driver unit.
- `tools/atspi-dump.py`: dumps Studio's AT-SPI tree as JSON (role, name, description, states, actions, screen extents). It never reads the text of editable fields.
- `tools/window-png.py`: turns `xwd -id <window>` into a PNG. It reads one window only, never the root window.

## Install

```sh
apps/studio-driver/linux/systemd/install.sh
systemctl --user status spooled-studio-session
journalctl --user -u spooled-studio-session -f
```

Linger is on for onesc, so the user manager and the session start at boot with no one logged in.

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
