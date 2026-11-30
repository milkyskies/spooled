# Printer fixtures

`x2d-running.json` is a report recorded from a Bambu Lab X2D, cut down to the fields near the ones the listener reads, with the model name replaced. The source is `tests/pybambu/X2D.json`, key `push_dual_nozzle`, in [ha-bambulab](https://github.com/greghesp/ha-bambulab/blob/544f80bb0d0563747c275dcfe46b20b7235a39a1/tests/pybambu/X2D.json) (MIT licence).

`x2d-trays.json` holds the `ams` and `vir_slot` sections of the same report, cut down to the ids, states, filament fields and presence bits.

`x2d-fitted.json` holds the `device.nozzle` and `device.plate` sections of the same report. The source replaces both serials with the text `**REDACTED**`, and this copy leaves them empty. A real serial never goes in here.

`slice_info.config` is not a captured file. It follows the writer in [BambuStudio's `bbs_3mf.cpp`](https://github.com/bambulab/BambuStudio/blob/23a33758933e712c6041e1f8f135f7d6b50004aa/src/libslic3r/Format/bbs_3mf.cpp#L9116), with invented values.
