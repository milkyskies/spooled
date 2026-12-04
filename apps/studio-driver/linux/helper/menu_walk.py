"""Studio's File menu and its preset manager's rows, driven with the pointer only.

Kept apart from studio_desktop.py and free of AT-SPI, so linux/helper/test_menu_walk.py can run it
against a fake Studio.

On 2026-12-04 the AT-SPI click action on "Batch Preset Management" opened the manager and left Studio's
main thread blocked for good: the action call waits while the menu handler runs the manager's modal loop.
So nothing here calls an AT-SPI action on a menu item: it moves and clicks the pointer at the item's
extents.
"""

import time

MENU_ROLES = {"menu", "menu item", "check menu item", "radio menu item"}

# How long a menu or submenu gets to show its next item.
MENU_WAIT = 3.0
POLL = 0.1
# Escape closes one level of a GTK menu at a time.
MAX_ESCAPES = 4
# GTK 3 takes a button release within 500 ms of the click that opened the menu as the end of that click, and
# ignores it. On 2026-12-04 a click on "Import Configs..." about 0.4 s after File opened did nothing.
OPEN_SETTLE = 0.8
# A submenu item gets the pointer a moment before the click, as a hand would give it.
HOVER_SETTLE = 0.2


class MenuError(Exception):
    pass


def same_name(a, b):
    return " ".join((a or "").split()).lower() == " ".join((b or "").split()).lower()


def centre(node):
    return node["x"] + node["width"] / 2, node["y"] + node["height"] / 2


def wait_for_item(ui, name, wait=MENU_WAIT):
    deadline = ui.now() + wait
    while True:
        for node in ui.menu_nodes():
            if node["role"] in MENU_ROLES and same_name(node["name"], name) and node["width"] > 0 and node["height"] > 0:
                return node
        if ui.now() >= deadline:
            return None
        ui.sleep(POLL)


def close_menus(ui):
    for _ in range(MAX_ESCAPES):
        if not ui.menu_nodes():
            return
        ui.escape()
        ui.sleep(POLL)


def walk_menu(ui, path, click):
    """Opens path[0] ("File") by clicking its painted title, hovers each submenu, and clicks the last item.

    With click False it only answers whether the last item shows, and closes the menu again. paths may name
    several items under the same title; they are all looked for in one opening.
    """
    return walk_menus(ui, [path], click)[0]


def walk_menus(ui, paths, click):
    if click and len(paths) != 1:
        raise MenuError("only one menu item can be clicked at a time")
    titles = {path[0] for path in paths}
    if len(titles) != 1:
        raise MenuError("every path must start at the same menu title")
    point = ui.title_point(paths[0][0])
    if point is None:
        raise MenuError(f"Studio's painted {paths[0][0]} menu title cannot be read")
    ui.click(*point)
    opened = ui.now()
    found = {}
    clicked = False
    # Items of the top level show as soon as the menu opens, and stay shown while a submenu opens beside them, so they are looked at first.
    order = sorted(range(len(paths)), key=lambda index: len(paths[index]))
    try:
        for index in order:
            path = paths[index]
            items = path[1:]
            shown = True
            for depth, name in enumerate(items):
                node = wait_for_item(ui, name)
                if node is None:
                    shown = False
                    break
                x, y = centre(node)
                if depth < len(items) - 1:
                    ui.move(x, y)
                elif click:
                    ui.move(x, y)
                    ui.sleep(max(HOVER_SETTLE, opened + OPEN_SETTLE - ui.now()))
                    ui.click(x, y)
                    clicked = True
            if click and not shown:
                raise MenuError(f"Studio's {path[0]} menu shows no {' > '.join(items)}")
            found[index] = shown
        return [found[index] for index in range(len(paths))]
    finally:
        if not clicked:
            close_menus(ui)


def labelled_toggles(nodes):
    """The manager's rows: each toggle button that the next node names with a label.

    nodes are the window's showing nodes in tree order, each with role, name and states.
    """
    rows = []
    for index, node in enumerate(nodes):
        if node["role"] != "toggle button" or index + 1 >= len(nodes):
            continue
        after = nodes[index + 1]
        if after["role"] != "label":
            continue
        rows.append({"node": node, "label": " ".join((after["name"] or "").split()), "ticked": "checked" in node["states"]})
    return rows


class Clock:
    def now(self):
        return time.monotonic()

    def sleep(self, seconds):
        time.sleep(seconds)
