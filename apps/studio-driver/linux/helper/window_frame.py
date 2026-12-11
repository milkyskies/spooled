"""Where the window manager draws a window's close box. Pure: it reads no X, so tests run without a display.

Studio's Send print job dialog ignores Escape on Linux, and xdotool's windowclose destroys the window and
windowkill kills Studio, so the helper closes the dialog by clicking the close box of its title bar.
"""

import re


class FrameError(Exception):
    pass


def parse_frame_extents(xprop_out):
    """_NET_FRAME_EXTENTS from `xprop -id N _NET_FRAME_EXTENTS` as (left, right, top, bottom), or None without it."""
    match = re.search(r"_NET_FRAME_EXTENTS\(CARDINAL\)\s*=\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+)", xprop_out)
    if match is None:
        return None
    return tuple(int(value) for value in match.groups())


def close_box_point(box, extents):
    """The root point of the close box: half the title bar's height in from the frame's top right corner.

    box is the client window's absolute x, y and width from xwininfo; extents is parse_frame_extents' answer.
    """
    if extents is None:
        raise FrameError("the window has no _NET_FRAME_EXTENTS, so its close box cannot be placed")
    top = extents[2]
    if top <= 0:
        raise FrameError("the window's frame has no title bar")
    half = round(top / 2)
    return (box["x"] + box["width"] - half, box["y"] - half)


def is_dialog(props):
    """A window Studio made for another one: transient for it, or typed as a dialog. Studio's main window is neither,
    and after a failed load on 2026-12-11 it was untitled while its "Warning" dialog was titled."""
    transient = re.search(r"^WM_TRANSIENT_FOR\b.*window id # 0x[0-9a-fA-F]+", props, re.MULTILINE) is not None
    return transient or "_NET_WM_WINDOW_TYPE_DIALOG" in props


def reveal_point(box, pointer):
    """The screen point reveal rests the pointer on: 10, 10 inside the window, or 14, 14 when the pointer is already there.
    No --sync: xdotool then waits for a move, and never returns when the pointer does not move (2026-12-11, err-3)."""
    point = (box["x"] + 10, box["y"] + 10)
    if pointer == point:
        point = (box["x"] + 14, box["y"] + 14)
    return point
