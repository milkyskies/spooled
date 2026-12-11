"""The Studio driver's Linux helper: one process, one JSON request and one JSON answer per line.

It reads Studio's AT-SPI tree, presses and clicks with xdotool, takes per-window screenshots with
xwd, and reads text with RapidOCR. The driver starts it once with DISPLAY and the session's
DBUS_SESSION_BUS_ADDRESS set, and starts it again when it dies. Coordinates are pixels of the
window's client area at scale 1, the same pixels as its screenshot.

It never reads the whole screen: a capture of the root window shows Studio's dialogs black.
It never reads the text of a password field, nor of any field in the Login window.
"""

import base64
import io
import json
import os
import re
import struct
import subprocess
import sys

import gi

# -I leaves the script's own folder off sys.path, and ax_tree lives beside it.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
gi.require_version("Atspi", "2.0")
from ax_tree import clean, tree_markdown  # noqa: E402
from gi.repository import Atspi  # noqa: E402
from menu_walk import Clock, MenuError, labelled_toggles, walk_menus  # noqa: E402
from PIL import Image  # noqa: E402
from window_frame import FrameError, close_box_point, is_dialog, parse_frame_extents, reveal_point  # noqa: E402

OFF_SCREEN = -2147483648
LOGIN_TITLE = "Login"
SECRET_ROLES = {"password text"}

PREFERRED_ACTIONS = ("click", "press", "activate", "jump", "toggle")

KEY_NAMES = {
    "escape": "Escape",
    "esc": "Escape",
    "return": "Return",
    "enter": "Return",
    "delete": "Delete",
    "forwarddelete": "Delete",
    "backspace": "BackSpace",
    "tab": "Tab",
    "space": "space",
    "up": "Up",
    "down": "Down",
    "left": "Left",
    "right": "Right",
    "home": "Home",
    "end": "End",
    "pageup": "Prior",
    "pagedown": "Next",
    "cmd": "ctrl",
    "command": "ctrl",
    "ctrl": "ctrl",
    "control": "ctrl",
    "shift": "shift",
    "alt": "alt",
    "option": "alt",
}


class HelperError(Exception):
    pass


def run(args, input_bytes=None, timeout=10):
    env = dict(os.environ, LC_ALL="C.UTF-8", LANG="C.UTF-8")
    result = subprocess.run(args, input=input_bytes, capture_output=True, timeout=timeout, env=env)
    if result.returncode != 0:
        message = result.stderr.decode("utf-8", "replace").strip() or f"exit code {result.returncode}"
        raise HelperError(f"{args[0]} failed: {message}")
    return result.stdout


def xdotool(*args):
    return run(["xdotool", *[str(arg) for arg in args]])


# X windows


def client_list():
    out = run(["xprop", "-root", "-notype", "_NET_CLIENT_LIST"]).decode()
    return [int(match, 16) for match in re.findall(r"0x[0-9a-fA-F]+", out)]


def unquote(text):
    return re.sub(r"\\(.)", r"\1", text)


def property_string(out, name):
    match = re.search(rf"^{name} = \"(.*)\"$", out, re.MULTILINE)
    return unquote(match.group(1)) if match else None


def geometry(window_id):
    out = run(["xwininfo", "-id", str(window_id)]).decode()

    def number(label):
        match = re.search(rf"{label}:\s+(-?\d+)", out)
        if not match:
            raise HelperError(f"xwininfo gave no {label} for window {window_id}")
        return int(match.group(1))

    return {
        "x": number("Absolute upper-left X"),
        "y": number("Absolute upper-left Y"),
        "width": number("Width"),
        "height": number("Height"),
        "viewable": "Map State: IsViewable" in out,
    }


def window_info(window_id):
    props = run(
        ["xprop", "-id", str(window_id), "-notype", "_NET_WM_NAME", "WM_NAME", "_NET_WM_STATE", "WM_TRANSIENT_FOR", "_NET_WM_WINDOW_TYPE"]
    ).decode()
    title = property_string(props, "_NET_WM_NAME") or property_string(props, "WM_NAME") or ""
    hidden = "_NET_WM_STATE_HIDDEN" in props
    box = geometry(window_id)
    return {
        "window_id": window_id,
        "title": title,
        "box": box,
        "hidden": hidden,
        "on_screen": box["viewable"] and not hidden,
        "dialog": is_dialog(props),
    }


def list_windows():
    windows = []
    for window_id in client_list():
        try:
            windows.append(window_info(window_id))
        except HelperError:
            continue
    return windows


def find_window(window_id):
    if window_id not in client_list():
        raise HelperError(f"window {window_id} is gone")
    return window_info(window_id)


def find_viewable_window(window_id):
    """find_window, or a window that _NET_CLIENT_LIST leaves out but xwininfo reports viewable.

    Studio's Send print job dialog was mapped but missing from the client list on 2026-12-05, so the
    driver finds it by name, and screenshot, reveal and close_box must take its id. Other ops keep find_window.
    """
    if window_id in client_list():
        return window_info(window_id)
    try:
        info = window_info(window_id)
    except HelperError:
        raise HelperError(f"window {window_id} is gone") from None
    if not info["box"]["viewable"]:
        raise HelperError(f"window {window_id} is not mapped")
    return info


def named_windows(title):
    """Every window titled exactly title, listed or not, mapped or not."""
    result = subprocess.run(
        ["xdotool", "search", "--name", "^" + re.escape(title) + "$"],
        capture_output=True,
        timeout=10,
        env=dict(os.environ, LC_ALL="C.UTF-8", LANG="C.UTF-8"),
    )
    out = result.stdout.decode().split()
    if result.returncode != 0:
        if result.returncode == 1 and not out:
            return []
        message = result.stderr.decode("utf-8", "replace").strip() or f"exit code {result.returncode}"
        raise HelperError(f"xdotool failed: {message}")
    listed = set(client_list())
    windows = []
    for window_id in (int(each) for each in out):
        try:
            info = window_info(window_id)
        except HelperError:
            continue
        if info["title"] != title:
            continue
        windows.append(
            {
                "window_id": window_id,
                "title": info["title"],
                "mapped": info["box"]["viewable"],
                "hidden": info["hidden"],
                "listed": window_id in listed,
                "bounds": {"width": info["box"]["width"], "height": info["box"]["height"]},
            }
        )
    return windows


def reveal(window):
    """Wakes a window Studio has mapped but not painted: activates it and rests the pointer in its empty top-left margin. Clicks nothing."""
    activate(window["window_id"])
    xdotool("mousemove", *reveal_point(window["box"], pointer_location()))


def pointer_location():
    out = xdotool("getmouselocation").decode()
    match = re.search(r"x:(-?\d+) y:(-?\d+)", out)
    return (int(match.group(1)), int(match.group(2))) if match else None



def close_box(window):
    """Clicks the window manager's close box of the window's title bar. Studio's Send dialog ignores Escape on Linux."""
    props = run(["xprop", "-id", str(window["window_id"]), "_NET_FRAME_EXTENTS"]).decode()
    try:
        x, y = close_box_point(window["box"], parse_frame_extents(props))
    except FrameError as error:
        raise HelperError(str(error)) from None
    xdotool("mousemove", "--sync", x, y, "click", "1")


def raise_window(window_id):
    try:
        xdotool("windowraise", window_id)
    except HelperError:
        pass


def activate(window_id):
    try:
        xdotool("windowactivate", "--sync", window_id)
    except (HelperError, subprocess.TimeoutExpired):
        raise_window(window_id)


# AT-SPI


def studio_app(name):
    desktop = Atspi.get_desktop(0)
    for index in range(desktop.get_child_count()):
        app = desktop.get_child_at_index(index)
        if app is not None and app.get_name() == name:
            return app
    return None


def screen_extents(accessible):
    try:
        box = accessible.get_extents(Atspi.CoordType.SCREEN)
    except Exception:
        return None
    if box.x == OFF_SCREEN or box.y == OFF_SCREEN:
        return None
    return box


def states(accessible):
    state_set = accessible.get_state_set()
    return {name for name, state in STATE_NAMES if state_set.contains(state)}


STATE_NAMES = [
    ("showing", Atspi.StateType.SHOWING),
    ("enabled", Atspi.StateType.ENABLED),
    ("sensitive", Atspi.StateType.SENSITIVE),
    ("checked", Atspi.StateType.CHECKED),
    ("editable", Atspi.StateType.EDITABLE),
]


def children(accessible):
    count = accessible.get_child_count()
    for index in range(count):
        child = accessible.get_child_at_index(index)
        if child is not None:
            yield child


def top_level_for(app, window):
    """The app's top-level accessible for an X window: the same title, then the nearest centre.

    AT-SPI gives a frame's extents with the window manager's decoration, so positions never match exactly.
    """
    box = window["box"]
    centre = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    best = None
    for candidate in children(app):
        if (candidate.get_name() or "") != window["title"]:
            continue
        extents = screen_extents(candidate)
        if extents is None:
            distance = float("inf")
        else:
            distance = abs(extents.x + extents.width / 2 - centre[0]) + abs(extents.y + extents.height / 2 - centre[1])
        if best is None or distance < best[0]:
            best = (distance, candidate)
    return None if best is None else best[1]


class LiveNode:
    """An AT-SPI accessible read the way ax_tree reads a node."""

    def __init__(self, accessible, window_title):
        self.accessible = accessible
        self.window_title = window_title
        self.role = accessible.get_role_name() or ""
        self.name = accessible.get_name() or ""
        self.description = accessible.get_description() or ""
        self.states = states(accessible)
        self.actions = action_names(accessible)

    def text(self):
        if self.role in SECRET_ROLES or self.window_title == LOGIN_TITLE:
            return ""
        try:
            text = self.accessible.get_text_iface()
            if text is None:
                return ""
            return text.get_text(0, text.get_character_count())
        except Exception:
            return ""

    def children(self):
        return [LiveNode(child, self.window_title) for child in children(self.accessible)]


def action_names(accessible):
    try:
        action = accessible.get_action_iface()
        if action is None:
            return []
        return [action.get_action_name(index) for index in range(action.get_n_actions())]
    except Exception:
        return []


# Each window's elements from its last tree, by index, so a press names what the driver read.
element_cache = {}


def window_tree(app, window):
    root = top_level_for(app, window)
    markdown, nodes = tree_markdown(None if root is None else LiveNode(root, window["title"]))
    element_cache[window["window_id"]] = [node.accessible for node in nodes]
    return markdown


def cached_element(app, window, index):
    elements = element_cache.get(window["window_id"])
    if elements is None:
        window_tree(app, window)
        elements = element_cache.get(window["window_id"], [])
    if index < 0 or index >= len(elements):
        raise HelperError(f"window {window['window_id']} has no element {index}")
    return elements[index]


def click_screen(window, x, y):
    activate(window["window_id"])
    xdotool("mousemove", "--sync", round(x), round(y))
    xdotool("click", "1")


def press(app, window, index):
    """The element's AT-SPI action when it has one, else a click at the centre of its extents."""
    element = cached_element(app, window, index)
    names = action_names(element)
    for preferred in PREFERRED_ACTIONS:
        if preferred in names:
            if not element.get_action_iface().do_action(names.index(preferred)):
                raise HelperError(f"Studio refused the {preferred} action of element {index}")
            return "action"
    extents = screen_extents(element)
    if extents is None or extents.width <= 0 or extents.height <= 0:
        raise HelperError(f"element {index} has no action and is not on screen")
    click_screen(window, extents.x + extents.width / 2, extents.y + extents.height / 2)
    return "click"


def window_elements(app, title):
    window = next((each for each in list_windows() if each["on_screen"] and each["title"] == title), None)
    if window is None:
        raise HelperError(f"Studio shows no window titled {title}")
    root = top_level_for(app, window)
    found = []

    def walk(accessible):
        if "showing" not in states(accessible):
            return
        found.append(accessible)
        for child in children(accessible):
            walk(child)

    if root is not None:
        walk(root)
    return window, found


def labelled(accessible, label):
    wanted = label.strip().lower()
    return clean(accessible.get_name()).lower() == wanted or clean(accessible.get_description()).lower() == wanted


def button_frames(app, title, label):
    window, found = window_elements(app, title)
    box = window["box"]
    frames = []
    for accessible in found:
        if accessible.get_role_name() not in ("push button", "toggle button") or not labelled(accessible, label):
            continue
        extents = screen_extents(accessible)
        if extents is None:
            continue
        frames.append(
            {"x": extents.x - box["x"], "y": extents.y - box["y"], "width": extents.width, "height": extents.height}
        )
    return frames


def manager_rows(app, title):
    """Studio's preset manager draws each row's box as an unnamed toggle button and names it with the label after it."""
    _window, found = window_elements(app, title)
    nodes = [
        {"role": accessible.get_role_name() or "", "name": accessible.get_name() or "", "states": states(accessible), "accessible": accessible}
        for accessible in found
    ]
    return labelled_toggles(nodes)


def checkboxes(app, title):
    return [{"label": row["label"], "ticked": row["ticked"]} for row in manager_rows(app, title)]


def toggle_checkbox(app, title, position):
    """The box's own click action, which ticks it without opening anything (measured 2026-12-04)."""
    rows = manager_rows(app, title)
    if position < 0 or position >= len(rows):
        raise HelperError(f"{title} has no checkbox {position}")
    box = rows[position]["node"]["accessible"]
    names = action_names(box)
    if "click" not in names:
        raise HelperError(f"checkbox {position} of {title} has no click action")
    if not box.get_action_iface().do_action(names.index("click")):
        raise HelperError(f"Studio refused to toggle checkbox {position} of {title}")


# Menus


def walk(accessible):
    yield accessible
    for child in children(accessible):
        yield from walk(child)


class StudioMenus(Clock):
    """Studio's painted menu bar and its GTK popups, which AT-SPI lists as app > window > menu > menu item only while open."""

    def __init__(self, app, window):
        self.app = app
        self.window = window

    def title_point(self, title):
        shot = screenshot(self.window)
        box = self.window["box"]
        # A crop of only the top 30 px is too thin for RapidOCR's detector, so the whole window is read and only the top lines count.
        lines = [each for each in read_text(shot["png"]) if each["y"] + each["height"] / 2 < 30]
        wanted = re.sub(r"\s+", "", title).lower()
        line = next((each for each in lines if re.sub(r"\s+", "", each["text"]).lower().endswith(wanted)), None)
        if line is None:
            return None
        return box["x"] + line["x"] + line["width"] / 2, box["y"] + line["y"] + line["height"] / 2

    def menu_nodes(self):
        nodes = []
        for top in children(self.app):
            if top.get_role_name() != "window":
                continue
            for accessible in walk(top):
                role = accessible.get_role_name() or ""
                if role not in ("menu", "menu item", "check menu item", "radio menu item"):
                    continue
                if "showing" not in states(accessible):
                    continue
                extents = screen_extents(accessible)
                if extents is None:
                    continue
                nodes.append({"role": role, "name": clean(accessible.get_name()), "x": extents.x, "y": extents.y, "width": extents.width, "height": extents.height})
        return nodes

    # No --sync: xdotool then waits for the pointer to move, and never returns when it is already there.
    def move(self, x, y):
        xdotool("mousemove", round(x), round(y))
        self.sleep(0.05)

    def click(self, x, y):
        self.move(x, y)
        xdotool("click", "1")

    def escape(self):
        xdotool("key", "Escape")


def menu(app, request):
    window = find_window(request["window_id"])
    paths = request.get("paths") or [request["path"]]
    try:
        found = walk_menus(StudioMenus(app, window), paths, bool(request.get("click")))
    except MenuError as error:
        raise HelperError(str(error)) from error
    if request.get("click"):
        return {}
    return {"found": all(found)}


# Screenshots and text


def screenshot(window):
    """One window's own pixels from xwd.

    Xvfb keeps no pixels of a covered window, so the window is activated first: openbox ignores a bare raise of a
    client window, and activating a window with a modal dialog focuses the dialog, as Studio's key window on macOS.
    """
    if not window["on_screen"]:
        raise HelperError(f"window {window['window_id']} is not on screen")
    activate(window["window_id"])
    data = run(["xwd", "-id", str(window["window_id"]), "-silent"], timeout=20)
    (header_size, version, fmt, _depth, width, height, _off, byte_order, _unit, _bit_order,
     _pad, bpp, bpl, _vclass, _rmask, _gmask, _bmask, _bprgb, ncolors) = struct.unpack(">19I", data[:76])
    if version != 7 or fmt != 2 or bpp not in (24, 32):
        raise HelperError(f"unsupported XWD: version {version}, format {fmt}, {bpp} bits a pixel")
    start = header_size + ncolors * 12
    raw = data[start:start + bpl * height]
    # Studio's main window has a 24-bit visual and its webview windows a 32-bit one.
    if bpp == 32:
        mode = "BGRX" if byte_order == 0 else "XRGB"
    else:
        mode = "BGR" if byte_order == 0 else "RGB"
    image = Image.frombytes("RGB", (width, height), raw, "raw", mode, bpl)
    out = io.BytesIO()
    image.save(out, format="PNG")
    return {"png": base64.b64encode(out.getvalue()).decode("ascii"), "width": width, "height": height}


ocr_engine = None


def read_text(png, crop=None, scale=1):
    """RapidOCR's lines with their boxes in the PNG's own pixels.

    With crop, only that region is read, enlarged by scale, and the boxes are mapped back to the whole PNG.
    """
    global ocr_engine
    if ocr_engine is None:
        from rapidocr import RapidOCR

        ocr_engine = RapidOCR()
    data = base64.b64decode(png)
    left = top = 0
    if crop is not None:
        image = Image.open(io.BytesIO(data)).convert("RGB")
        left, top = round(crop["x"]), round(crop["y"])
        right = min(image.width, left + round(crop["width"]))
        bottom = min(image.height, top + round(crop["height"]))
        if right <= left or bottom <= top:
            return []
        region = image.crop((left, top, right, bottom))
        if scale != 1:
            region = region.resize((round(region.width * scale), round(region.height * scale)), Image.LANCZOS)
        out = io.BytesIO()
        region.save(out, format="PNG")
        data = out.getvalue()
    else:
        scale = 1
    result = ocr_engine(data)
    if result.txts is None:
        return []
    lines = []
    for text, box, score in zip(result.txts, result.boxes, result.scores):
        xs = [float(point[0]) / scale + left for point in box]
        ys = [float(point[1]) / scale + top for point in box]
        lines.append(
            {
                "text": text,
                "x": min(xs),
                "y": min(ys),
                "width": max(xs) - min(xs),
                "height": max(ys) - min(ys),
                "score": float(score),
            }
        )
    return lines


def fit(window, width, height):
    """Moves the window to the display's top left corner and sets its client size."""
    xdotool("windowsize", window["window_id"], int(width), int(height))
    xdotool("windowmove", window["window_id"], 0, 0)


# Input


def key_combo(keys):
    return "+".join(KEY_NAMES.get(key.lower(), key) for key in keys)


def press_keys(keys):
    xdotool("key", "--clearmodifiers", key_combo(keys))


def type_text(text):
    run(["xdotool", "type", "--clearmodifiers", "--delay", "20", "--", text], timeout=60)


# Requests


def handle(request, app_name):
    op = request.get("op")
    if op == "ocr":
        return read_text(request["png"], request.get("crop"), request.get("scale", 1))
    if op == "fit":
        fit(find_window(request["window_id"]), request["width"], request["height"])
        return None
    if op == "windows":
        return [
            {
                "window_id": window["window_id"],
                "title": window["title"],
                "layer": 0,
                "is_on_screen": window["on_screen"],
                "dialog": window["dialog"],
                "bounds": {"width": window["box"]["width"], "height": window["box"]["height"]},
            }
            for window in list_windows()
        ]
    if op in ("key", "type") and request.get("window_id") is not None:
        activate(find_window(request["window_id"])["window_id"])
    if op == "key":
        press_keys(request["keys"])
        return None
    if op == "type":
        type_text(request["text"])
        return None
    if op == "screenshot":
        return screenshot(find_viewable_window(request["window_id"]))
    if op == "named":
        return named_windows(request["title"])
    if op == "reveal":
        reveal(find_viewable_window(request["window_id"]))
        return None
    if op == "close_box":
        close_box(find_viewable_window(request["window_id"]))
        return None
    if op == "click":
        window = find_window(request["window_id"])
        activate(window["window_id"])
        xdotool("mousemove", "--window", window["window_id"], "--sync", round(request["x"]), round(request["y"]))
        xdotool("click", "1")
        return None

    app = studio_app(app_name)
    if op == "app":
        return None if app is None else {"pid": app.get_process_id()}
    if app is None:
        raise HelperError(f"{app_name} is not on the accessibility bus")
    if op == "tree":
        return window_tree(app, find_window(request["window_id"]))
    if op == "press":
        return press(app, find_window(request["window_id"]), request["index"])
    if op == "frames":
        return button_frames(app, request["title"], request["label"])
    if op == "checkboxes":
        return checkboxes(app, request["title"])
    if op == "toggle":
        toggle_checkbox(app, request["title"], request["position"])
        return None
    if op == "menu":
        return menu(app, request)
    raise HelperError(f"unknown request {op!r}")


def main():
    app_name = os.environ.get("STUDIO_ATSPI_APP", "bambu-studio")
    Atspi.set_timeout(5000, 15000)
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            request = json.loads(line)
            answer = {"ok": True, "result": handle(request, app_name)}
        except subprocess.TimeoutExpired as error:
            answer = {"ok": False, "error": f"{error.cmd[0]} timed out"}
        except Exception as error:
            answer = {"ok": False, "error": str(error) or type(error).__name__}
        sys.stdout.write(json.dumps(answer, ensure_ascii=False) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
