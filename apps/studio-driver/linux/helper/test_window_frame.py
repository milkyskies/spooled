"""Tests for window_frame. vitest runs it through src/infrastructure/window-frame.test.ts."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from window_frame import FrameError, close_box_point, parse_frame_extents  # noqa: E402


def check(condition, value):
    if not condition:
        raise AssertionError(repr(value))


def test_places_the_close_box_measured_on_2026_12_05():
    extents = parse_frame_extents("_NET_FRAME_EXTENTS(CARDINAL) = 1, 1, 20, 1\n")
    check(extents == (1, 1, 20, 1), extents)
    point = close_box_point({"x": 609, "y": 217, "width": 700}, extents)
    check(point == (1299, 207), point)


def test_refuses_a_window_without_frame_extents():
    extents = parse_frame_extents("_NET_FRAME_EXTENTS:  not found.\n")
    check(extents is None, extents)
    try:
        close_box_point({"x": 609, "y": 217, "width": 700}, extents)
    except FrameError:
        return
    raise AssertionError("close_box_point placed a close box without frame extents")


if __name__ == "__main__":
    tests = [value for name, value in sorted(globals().items()) if name.startswith("test_")]
    for test in tests:
        test()
        print(f"ok {test.__name__}")
