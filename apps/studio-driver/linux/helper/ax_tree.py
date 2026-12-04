"""Studio's AT-SPI tree written in cua-driver's tree_markdown, so the driver's parseAxTree and findButton read it unchanged.

Only nodes AT-SPI marks "showing" are written: Studio keeps its hidden pages in the tree, and the Home page would
otherwise list the Device page's Stop. Every written node gets an index, in the order written, which a press names.

Run as a script, it converts a saved dump from linux/tools/atspi-dump.py: ax_tree.py <dump.json> <window title>.
"""

import json
import re
import sys

AX_ROLES = {
    "frame": "AXWindow",
    "dialog": "AXWindow",
    "file chooser": "AXWindow",
    "window": "AXWindow",
    "alert": "AXWindow",
    "push button": "AXButton",
    "toggle button": "AXButton",
    "check box": "AXCheckBox",
    "radio button": "AXRadioButton",
    "label": "AXStaticText",
    "static": "AXStaticText",
    "text": "AXTextField",
    "entry": "AXTextField",
    "password text": "AXTextField",
    "spin button": "AXIncrementor",
    "combo box": "AXComboBox",
    "panel": "AXGroup",
    "filler": "AXGroup",
    "viewport": "AXGroup",
    "section": "AXGroup",
    "info bar": "AXGroup",
    "paragraph": "AXGroup",
    "status bar": "AXGroup",
    "page tab list": "AXTabGroup",
    "page tab": "AXRadioButton",
    "scroll pane": "AXScrollArea",
    "scroll bar": "AXScrollBar",
    "image": "AXImage",
    "icon": "AXImage",
    "list": "AXList",
    "list item": "AXRow",
    "table": "AXTable",
    "tree table": "AXOutline",
    "table cell": "AXCell",
    "table row": "AXRow",
    "menu bar": "AXMenuBar",
    "menu": "AXMenu",
    "menu item": "AXMenuItem",
    "check menu item": "AXMenuItem",
    "radio menu item": "AXMenuItem",
    "document web": "AXWebArea",
    "document frame": "AXWebArea",
    "link": "AXLink",
    "heading": "AXHeading",
    "slider": "AXSlider",
    "progress bar": "AXProgressIndicator",
    "separator": "AXSplitter",
    "tool bar": "AXToolbar",
    "split pane": "AXSplitGroup",
}

# Roles whose greyed-out state matters. GTK leaves "enabled" off plain labels, which are never pressed.
PRESSABLE_ROLES = {
    "push button",
    "toggle button",
    "check box",
    "radio button",
    "text",
    "entry",
    "spin button",
    "combo box",
    "menu item",
    "page tab",
    "slider",
    "link",
}

FIELD_ROLES = {"text", "entry", "spin button", "password text"}
LABEL_ROLES = {"label", "static"}


def clean(text):
    return re.sub(r"\s+", " ", text or "").strip()


def unquoted(text):
    # A title or value runs to the next double quote in parseAxTree, so its own quotes become single ones.
    return clean(text).replace('"', "'")


def ax_role(role):
    return AX_ROLES.get(role) or "AX" + "".join(part.capitalize() for part in re.split(r"[\s_-]+", role) if part)


def element_line(depth, index, node):
    """node has role, name, description, states (a set), actions (a list) and text() (a field's words, or "")."""
    role = node.role or "unknown"
    name = unquoted(node.name)
    parts = [f"{'  ' * depth}- [{index}] {ax_role(role)}"]

    if role in LABEL_ROLES:
        value = name or unquoted(node.text())
        if value:
            parts.append(f' = "{value}"')
    else:
        if name:
            parts.append(f' "{name}"')
        if role in FIELD_ROLES:
            parts.append(f' = "{unquoted(node.text())}"')

    description = clean(node.description)
    if description:
        parts.append(f' help="{description}"')
    if role in PRESSABLE_ROLES and not ({"enabled", "sensitive"} <= node.states):
        parts.append(" DISABLED")
    if node.actions:
        parts.append(f" actions=[{', '.join(node.actions)}]")
    return "".join(parts)


def tree_markdown(root):
    """The markdown, and the nodes in index order."""
    lines = ['- AXApplication "Bambu Studio"']
    nodes = []

    def walk(node, depth, is_root):
        if not is_root and "showing" not in node.states:
            return
        lines.append(element_line(depth, len(nodes), node))
        nodes.append(node)
        for child in node.children():
            walk(child, depth + 1, False)

    if root is not None:
        walk(root, 1, True)
    return "\n".join(lines), nodes


class DumpNode:
    """A node of linux/tools/atspi-dump.py's JSON. The dump never holds the text of editable fields."""

    def __init__(self, raw):
        self.raw = raw
        self.role = raw.get("role") or ""
        self.name = raw.get("name") or ""
        self.description = raw.get("description") or ""
        self.states = set(raw.get("states") or [])
        self.actions = list(raw.get("actions") or [])

    def text(self):
        return self.raw.get("text") or ""

    def children(self):
        return [DumpNode(child) for child in self.raw.get("children") or []]


def dump_window(dump, title):
    for app in dump:
        for window in app.get("windows") or app.get("children") or []:
            if window.get("name") == title:
                return DumpNode(window)
    return None


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as file:
        saved = json.load(file)
    markdown, _nodes = tree_markdown(dump_window(saved, sys.argv[2]))
    print(markdown)
