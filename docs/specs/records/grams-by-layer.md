# Count the real filament of a stopped print

A print that fails at layer 120 of 355 did not use all of the plate's 61 grams. It used about the filament of 120 layers. Layers differ: the first layers of a base use far more filament than the thin top of a hook.

With this feature, spooled charges a failed or cancelled print the filament of the layers that were printed, as an estimate marked "estimated". The spool weight and the cost of the failure then match the waste.

Today a failed print gets a linear share: grams times the progress percent. Progress is time, not filament, so the share can be off by a lot on a plate with a heavy base. The sliced file already holds the data for a better answer.

**Status.** built, not tried on the real printer · **Owns.** how the grams of an unfinished print are estimated · **Needs.** the sliced file, the printer connection · **Size.** medium

## As built

- The layer comes from the printer's own counter. The sliced G-code marks each layer with `M73 L<n>` and states `; total layer number: N` in its header. The first guess, a `layer num` comment, is not in the X2D files.
- The feed is the extruded length of each layer, read with `M82` or `M83`, `G92 E` and signed values, so a retraction is subtracted. The feed before layer 1 is part of the whole, and the layer in progress counts in full.
- A filament change is a `T<n>` command, counted only for the filaments the plate lists. `T65279` and `T65535` are ignored. A plate with no `T` command prints on its lowest listed filament.
- On the owner's files the hotel's feed gives about 69 g against 68.15 g in the plate, and the cradle's two filaments give a feed ratio of 1.67 against 1.75 in grams.
- Three tiers. A file whose layer count equals the printer's gives `layers`. A print with a layer count but no usable file gives `layer-count` and needs review. A print with no layer gives the old share by progress.
- The stored layer is in the running record. A layer counts only while the print runs, within the count, and the highest seen is kept, so a reset to 0 and a stale layer are ignored.
- A print that fails before layer 1 stores no layer and takes the progress share.
- Prints recorded before this feature keep their grams. The owner corrects them by hand.
- Not verified: the printer's real `layer_num` reports, a real stop, the hook coupon plate (it has no slice info), and a file that Studio sliced again.

## Decision

Proposal: estimate from the file's own layer markers.

- Each layer in the sliced file carries a marker, and the filament pushed in each layer can be added up from the file. Seen on the owner's own X2D files: markers exist in the hotel plate (355), the cradle plate (350) and the hook coupon plate (188).
- The estimate is the plate's grams for each filament times the share of that filament's feed that was done at the last layer. The layer in progress counts in full, because filament is already pulled.
- Retractions are subtracted from the feed, as in Bambuddy.
- A print that fails before the first layer is charged nothing. Bambuddy fixed a bug where such a print was charged for a full plate.
- The last layer seen is stored in the running record ([save a print when it starts](save-print-at-start.md)), because some printers reset the layer to 0 at the end of a print, and a restart loses memory.
- A stale layer at the start (357 of 357 at 0 percent, left from the last print) is ignored until the new print reports its own layer.
- The estimate is marked "estimated" on the print. Weighing the spool and correcting the grams ([correct a print after it is recorded](editable-print-results.md)) is always more accurate.
- With no layer data, the linear share stays as the fallback.

The method must not depend on filament change commands in the file. The single-filament hotel plate has no filament selection before it starts extruding: its only such command is the end of the print. A parser that waits for one counts none of the hotel's filament. Seen in the owner's file. The two-filament plates use a change command per switch, and the end sequence of the hook coupon holds two bogus filament numbers that a naive parser takes for real filaments. So the file's feed is split by the filament it is printed with, starting from the first filament the plate lists.

Where the file comes from: the plate's finished G-code as the owner's tools already save it at slicing time, or the stored file ([stored sliced file](stored-sliced-file.md)). The file Studio sends may differ from the one the plate tool saved, because a print started from the Studio window slices again. That is unverified. The file is trusted only when its name and layer count equal the printer's.

## Behaviour

1. A print stops at layer 120 of 355.
2. spooled reads the stored layer, sums the feed up to layer 120 for each filament, and divides by the whole feed.
3. The print shows "Failed, 21 g (estimated)" and the spool weights fall by the same amount.
4. The owner can weigh the spool and correct the number.

## Edge cases

| Situation | What happens |
|---|---|
| Fails before the first layer | 0 g, with "no layer printed" |
| The printer resets the layer at the end | The stored last layer is used |
| The first report of a new print shows the old layer | Ignored until the new print reports a layer lower than the last print's total, or a changed job |
| spooled was down when the print failed | The last stored layer is used. The estimate is low by the layers printed during the outage, and says so |
| The sliced file is missing | The linear share, marked "estimated by progress" |
| The file does not match (different name or layer count) | The linear share. A wrong file would give a confident wrong number |
| Two filaments, one failed to load | The feed of that filament up to the layer is charged to its spool, even if little came out. This is the safe over-count |
| A runout backup switched spools | [Spool per layer](spool-per-layer.md) splits the grams between spools |
| The cancelled print is stopped during the start sequence | Before the first layer: 0 g |
| The print succeeds | The plate's grams, as today. This feature is not used |
| The nozzle was clogged and the print continued without filament | The estimate over-counts. Bambuddy has no answer either. The owner corrects by weight |
| Two nozzles on the X2D | Each filament is charged to the spool in its slot. Which field names the slot behind each nozzle on the X2D is not checked |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The file cannot be parsed | Nothing. The share by progress is used | The print |
| The markers are absent | The share by progress | Everything else |
| The layer count disagrees with the file's | The share by progress, with a note | The stored layer |

## Alternatives

- **Keep the linear share.** Simple. Wrong on heavy bases.
- **Read the printer's own used-filament report.** Not seen on our X2D.
- **Always ask for a weighed value.** The most exact, and too slow for a phone.

## Consequences

- Waste costs get close to real.
- The parser of the file's feed must be tested against the three owner plates.
- The estimate is never shown as fact.

## Not in this feature

- Writing the weight back to the spool from a scale.
- The failure reason: [failure reasons](failure-reasons.md).
- Spool switches in the middle of a print: [spool per layer](spool-per-layer.md).

## How we know it works

- On the three owner plates, add the feed of all layers and compare with the plate's grams. Within a small margin.
- A print stopped at layer 1, layer 177 and the last layer gives a rising number.
- A stale layer at start is not charged.
- On the real X2D: stop a print on purpose, weigh the spool before and after, compare. Nobody has done this.

## Open

- Is the margin of the estimate small enough? The test above decides.
- Does the X2D's progress include the start sequence? Not checked.
- Does the file Studio sends match the stored plate? Unverified.

## Sources

- Bambuddy: backend/app/utils/threemf_tools.py, backend/app/services/usage_tracker.py, CHANGELOG.md (the entries on the stale layer, the layer reset and the print that fails before the first layer)
- spooled: apps/api/src/domain/services/attribute-print.ts, apps/api/src/domain/models/sliced-filament.ts, apps/api/src/infrastructure/printer/bambu-files.ts, apps/api/src/infrastructure/printer/slice-info.ts, apps/api/src/application/use-case/follow-printer.ts
- The owner's sliced files, read only: projects/shrimp-hotel/prints/hotel.3mf, projects/dryer-stand/prints/cradle.3mf, projects/banto-mount/prints/hook-coupon.3mf
