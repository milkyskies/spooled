# Printer fixtures

`x2d-running.json` is a report recorded from a Bambu Lab X2D, cut down to the fields near the ones the listener reads, with the model name replaced. The source is `tests/pybambu/X2D.json`, key `push_dual_nozzle`, in [ha-bambulab](https://github.com/greghesp/ha-bambulab/blob/544f80bb0d0563747c275dcfe46b20b7235a39a1/tests/pybambu/X2D.json) (MIT licence).

`x2d-trays.json` holds the `ams` and `vir_slot` sections of the same report, cut down to the ids, states, filament fields and presence bits.

`x2d-fitted.json` holds the `device.nozzle` and `device.plate` sections of the same report. The source replaces both serials with the text `**REDACTED**`, and this copy leaves them empty. A real serial never goes in here.

`slice_info.config` is not a captured file. It follows the writer in [BambuStudio's `bbs_3mf.cpp`](https://github.com/bambulab/BambuStudio/blob/23a33758933e712c6041e1f8f135f7d6b50004aa/src/libslic3r/Format/bbs_3mf.cpp#L9116), with invented values.

`x2d-printing.json` and `x2d-finished.json` are two reports from our own X2D (firmware 01.03.00.00) in the anchor print of 2026-12-02: one at 26 percent and the last one before the end. Each is cut down to the fields the listener reads for the live details, with the print ids replaced by an invented number. The serial, access code, address and account ids are not in them, and none ever goes in here.

`camera-picture.jpg` is not from the printer. It is one 32 by 24 frame of ffmpeg's `testsrc` pattern, encoded the way the camera feed encodes pictures.

`outside-print.gcode.3mf` is cut down from a file the printer was sent from the Bambu cloud on 2026-12-05, for a print started outside spooled. It holds only `Metadata/slice_info.config` and `Metadata/plate_1.json`, copied as they are, and a fake 3-line `Metadata/plate_1.gcode`. The full file holds a MakerWorld designer's model under the Standard Digital File License, with their user ids, so it is not in the repository.
