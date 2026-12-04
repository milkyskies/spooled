#!/usr/bin/python3
"""Dump Bambu Studio's AT-SPI tree as JSON, for Linux fixtures.

Run on ceres with the session's bus and display:
  DISPLAY=:77 DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/spooled-studio/bus \
    /usr/bin/python3 -I atspi-dump.py [window title] > out.json

With a title, only top-level windows whose name equals it. Each node keeps
role, name, description, actions, states and screen extents, which is what
the Linux backend reads. Text in editable fields is never read, so a dump
cannot hold anything typed into a form.
"""
import json
import warnings
import sys

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi  # noqa: E402

MAX_DEPTH = 60
warnings.simplefilter("ignore", DeprecationWarning)


def node(acc, depth):
    role = acc.get_role_name()
    states = acc.get_state_set()
    out = {
        "role": role,
        "name": acc.get_name() or "",
        "description": acc.get_description() or "",
        "states": sorted(
            Atspi.StateType(s).value_nick
            for s in range(Atspi.StateType.LAST_DEFINED)
            if states.contains(Atspi.StateType(s))
        ),
    }
    try:
        e = acc.get_extents(Atspi.CoordType.SCREEN)
        out["extents"] = [e.x, e.y, e.width, e.height]
    except Exception:
        pass
    try:
        act = acc.get_action_iface()
        if act is not None:
            out["actions"] = [act.get_action_name(i) for i in range(act.get_n_actions())]
    except Exception:
        pass
    if role in ("label", "static", "push button", "page tab", "panel", "menu item") and not out["name"]:
        try:
            t = acc.get_text_iface()
            if t is not None and not states.contains(Atspi.StateType.EDITABLE):
                out["text"] = t.get_text(0, min(t.get_character_count(), 500))
        except Exception:
            pass
    if depth < MAX_DEPTH:
        children = []
        for i in range(acc.get_child_count()):
            child = acc.get_child_at_index(i)
            if child is not None:
                children.append(node(child, depth + 1))
        if children:
            out["children"] = children
    return out


def main():
    want = sys.argv[1] if len(sys.argv) > 1 else None
    desktop = Atspi.get_desktop(0)
    apps = []
    for i in range(desktop.get_child_count()):
        app = desktop.get_child_at_index(i)
        if app is None:
            continue
        windows = []
        for j in range(app.get_child_count()):
            w = app.get_child_at_index(j)
            if w is None or (want is not None and (w.get_name() or "") != want):
                continue
            windows.append(node(w, 0))
        if windows or want is None:
            apps.append({"app": app.get_name() or "", "windows": windows})
    json.dump(apps, sys.stdout, indent=1, ensure_ascii=False)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
