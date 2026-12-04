#!/usr/bin/python3
"""Save one X window as PNG: xwd -id <window> | window-png.py out.png

Reads only the window named, never the root window: a capture of the whole
screen shows Studio's dialogs black. Handles the ZPixmap 24/32-bit XWD that
Xvfb at depth 24 gives.
"""
import struct
import sys

from PIL import Image

data = sys.stdin.buffer.read()
(header_size, version, fmt, depth, width, height, _off, byte_order, _unit, _bit_order,
 _pad, bpp, bpl, _vclass, _rmask, _gmask, _bmask, _bprgb, ncolors) = struct.unpack(">19I", data[:76])
if version != 7 or fmt != 2 or bpp != 32:
    sys.exit(f"unsupported XWD: version {version}, format {fmt}, {bpp} bits a pixel")
start = header_size + ncolors * 12
raw = data[start:start + bpl * height]
mode = "BGRX" if byte_order == 0 else "XRGB"
Image.frombytes("RGB", (width, height), raw, "raw", mode, bpl).save(sys.argv[1])
