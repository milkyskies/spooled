"""Runs menu_walk against a fake Studio. vitest runs it through src/infrastructure/menu-walk.test.ts.

The fake shows the File menu only after a click on its painted title, opens Import's submenu only while the
pointer rests on Import, records every pointer move, click and key, and fails the test on any AT-SPI action
on a menu item.
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from menu_walk import MenuError, labelled_toggles, walk_menu, walk_menus  # noqa: E402

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "fixtures", "linux", "presets-manager-filament.atspi.json")


class ActionTaken(AssertionError):
    pass


class Accessible:
    def __init__(self, name):
        self.name = name

    def do_action(self, _index):
        raise ActionTaken(f"an AT-SPI action was called on the menu item {self.name}")


def item(role, name, x, y):
    return {"role": role, "name": name, "x": x, "y": y, "width": 200, "height": 24, "accessible": Accessible(name)}


TOP = [
    item("menu item", "New Project", 10, 30),
    item("menu", "Import", 10, 54),
    item("menu item", "Batch Preset Management", 10, 78),
]
IMPORT = [item("menu item", "Import 3MF/STL/STEP/SVG/OBJ/AMF...", 212, 54), item("menu item", "Import Configs...", 212, 78)]


class FakeStudio:
    def __init__(self, title_read=True):
        self.title_read = title_read
        self.open = False
        self.opened_at = 0.0
        self.pointer = (0, 0)
        self.events = []
        self.clock = 0.0

    def now(self):
        return self.clock

    def sleep(self, seconds):
        self.clock += seconds

    def title_point(self, title):
        return (38, 14) if self.title_read and title == "File" else None

    def menu_nodes(self):
        if not self.open:
            return []
        hovering_import = TOP[1]["y"] <= self.pointer[1] < TOP[1]["y"] + 24 and self.pointer[0] < 210
        return TOP + (IMPORT if hovering_import or self.pointer[0] >= 212 else [])

    def move(self, x, y):
        self.pointer = (x, y)
        self.events.append(("move", round(x), round(y)))

    def click(self, x, y):
        self.pointer = (x, y)
        self.events.append(("click", round(x), round(y)))
        if (round(x), round(y)) == (38, 14):
            self.open = not self.open
            self.opened_at = self.clock
        elif self.open and self.clock - self.opened_at < 0.5:
            # GTK 3 ignores a release this soon after the click that opened the menu.
            self.events.append(("ignored",))
        elif self.open:
            hit = next((node for node in self.menu_nodes() if node["x"] <= x < node["x"] + 200 and node["y"] <= y < node["y"] + 24), None)
            if hit is not None:
                self.events.append(("activated", hit["name"]))
                self.open = False

    def escape(self):
        self.events.append(("escape",))
        self.open = False


def check(condition, message):
    if not condition:
        raise AssertionError(message)


def test_clicks_import_configs_with_the_pointer():
    studio = FakeStudio()
    walk_menu(studio, ["File", "Import", "Import Configs..."], True)
    check(studio.events == [("click", 38, 14), ("move", 110, 66), ("move", 312, 90), ("click", 312, 90), ("activated", "Import Configs...")], studio.events)


def test_clicks_batch_preset_management():
    studio = FakeStudio()
    walk_menu(studio, ["File", "Batch Preset Management"], True)
    check(studio.events[-1] == ("activated", "Batch Preset Management"), studio.events)


def test_finds_both_preset_items_in_one_opening_and_closes_the_menu():
    studio = FakeStudio()
    found = walk_menus(studio, [["File", "Import", "Import Configs..."], ["File", "Batch Preset Management"]], False)
    check(found == [True, True], found)
    check([event for event in studio.events if event[0] == "click"] == [("click", 38, 14)], studio.events)
    check(not any(event[0] == "activated" for event in studio.events), studio.events)
    check(studio.events[-1] == ("escape",) and not studio.open, studio.events)


def test_answers_false_for_a_missing_item_and_closes_the_menu():
    studio = FakeStudio()
    found = walk_menus(studio, [["File", "Import", "Import Bundle..."]], False)
    check(found == [False], found)
    check(not studio.open, studio.events)


def test_fails_a_click_on_a_missing_item_and_closes_the_menu():
    studio = FakeStudio()
    try:
        walk_menu(studio, ["File", "Export Configs..."], True)
    except MenuError as error:
        check("Export Configs..." in str(error), str(error))
    else:
        raise AssertionError("a missing item was clicked")
    check(not studio.open, studio.events)


def test_fails_when_the_painted_title_is_not_read():
    studio = FakeStudio(title_read=False)
    try:
        walk_menu(studio, ["File", "Batch Preset Management"], True)
    except MenuError:
        pass
    else:
        raise AssertionError("the menu opened without its title")
    check(studio.events == [], studio.events)


def showing_nodes(node):
    if "showing" not in (node.get("states") or []):
        return []
    found = [{"role": node.get("role"), "name": node.get("name") or "", "states": node.get("states") or []}]
    for child in node.get("children") or []:
        found.extend(showing_nodes(child))
    return found


def test_reads_the_manager_rows_from_toggle_buttons_and_their_labels():
    with open(FIXTURE, encoding="utf-8") as file:
        window = json.load(file)[0]["windows"][0]
    nodes = showing_nodes(window)
    rows = labelled_toggles(nodes)
    labels = [row["label"] for row in rows]
    check(labels[0] == "GENESIS PLA+ 白" and labels[1] == "GENESIS PLA+ 白 @BBL X2D 0.4 nozzle", labels)
    check("spooled probe delete me @BBL X2D 0.4 nozzle" in labels and labels[-1] == "Select All", labels)
    check(len(rows) == 17 and not any(row["ticked"] for row in rows), rows)
    nodes[[index for index, node in enumerate(nodes) if node["role"] == "toggle button"][2]]["states"].append("checked")
    check([row["label"] for row in labelled_toggles(nodes) if row["ticked"]] == ["GENESIS PLA+ 白 @BBL X2D 0.4 nozzle"], "ticked")


if __name__ == "__main__":
    tests = [value for name, value in sorted(globals().items()) if name.startswith("test_")]
    for test in tests:
        test()
        print(f"ok {test.__name__}")
