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
