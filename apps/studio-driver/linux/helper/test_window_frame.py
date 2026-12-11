"""Tests for window_frame. vitest runs it through src/infrastructure/window-frame.test.ts."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from window_frame import FrameError, close_box_point, is_dialog, parse_frame_extents, reveal_point  # noqa: E402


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


def test_tells_studios_warning_dialog_from_its_untitled_main_window_measured_on_2026_12_11():
    warning = (
        'WM_NAME = "Warning"\nWM_TRANSIENT_FOR: window id # 0x400025\n'
        "_NET_WM_WINDOW_TYPE = _NET_WM_WINDOW_TYPE_DIALOG\n_NET_WM_STATE = _NET_WM_STATE_MODAL\n"
    )
    main = '_NET_WM_NAME = ""\nWM_NAME = ""\n_NET_WM_STATE = \nWM_TRANSIENT_FOR:  not found.\n_NET_WM_WINDOW_TYPE:  not found.\n'
    check(is_dialog(warning), warning)
    check(not is_dialog(main), main)


def test_reveal_moves_the_pointer_even_when_it_already_rests_on_the_point():
    box = {"x": 1, "y": 22}
    check(reveal_point(box, (718, 528)) == (11, 32), reveal_point(box, (718, 528)))
    check(reveal_point(box, (11, 32)) == (15, 36), reveal_point(box, (11, 32)))
    check(reveal_point(box, None) == (11, 32), reveal_point(box, None))


if __name__ == "__main__":
    tests = [value for name, value in sorted(globals().items()) if name.startswith("test_")]
    for test in tests:
        test()
        print(f"ok {test.__name__}")
