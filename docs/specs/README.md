# Feature specs

spooled keeps the records of the shop and follows one Bambu Lab X2D. Bambuddy is an open-source printer app with many features that spooled lacks. Each file here describes one feature that could be built into spooled, what it does when things go wrong, and what still has to be decided.

A spec is written like a decision record and holds no code. Someone can read it on a phone and agree or disagree with it. The builder reads Bambuddy's source and spooled's code when the feature is built.

**Status.** how each proposed feature should work. Which are approved, being built or built is in the [GitHub issues](https://github.com/milkyskies/spooled/issues), one per spec · **Owns.** the list of proposed features and the shape of a spec

## Rules for a spec

- One feature per file, in the folder of its group.
- No code: no code blocks, payloads, table definitions, function names or type names. A file path appears only under Sources, except the one command an agent must run exactly, where the command is the contract.
- Name the thing, then say what happens to it. Plain words, full sentences, no abbreviations.
- A choice nobody has approved is a proposal. Only the owner's own decisions are written as decided.
- A fact about the printer says where it comes from: seen on our X2D, read in Bambuddy's source, or not checked.
- One owner per fact. Link to the other spec instead of repeating it.
- An answer to an open question goes into the spec, and the line leaves its Open section. The issue tracks the work.

## Shape of a spec

1. **Title, then an overview of two to four short paragraphs**: the background, what the feature is with one concrete example from the shop, and what spooled does today.
2. **The metadata line**: status, what the file owns, what it needs (nothing, the printer connection, the Studio driver, LAN Only Liveview), size (small, medium, large).
3. **Decision**: what we propose and why.
4. **Behaviour**: what the owner sees and does, step by step, on the phone first.
5. **Edge cases**: each situation and what happens, as a table.
6. **Errors**: what can fail, what the owner is told, what is kept, what is tried again.
7. **Alternatives**: what else was considered and why not.
8. **Consequences**: what gets easier, what gets harder, what must be looked after.
9. **Not in this feature**.
10. **How we know it works**: checks in plain words, including the ones that need the real printer.
11. **Open**: what has to be answered, and by whom.
12. **Sources**: Bambuddy files read, spooled files read.

## Decided for every spec

- spooled is the only record. Parts of Bambuddy are ported into spooled, and Bambuddy is neither run nor forked.
- Developer Mode is off and stays off. Every printer control goes through Bambu Studio by way of the Studio driver ([commands through Bambu Studio](control/through-studio.md)). Where Studio has no control for a job, the spec says so as an open question for the owner, and nothing is built for it.
- Bambu Studio stays the slicer.
- One printer, one owner, mostly on a phone.
- Ported code keeps Bambuddy's AGPL copyright notice in a marked folder.
- Ported code is rewritten in spooled's functional style, with pattern matching over every case. Bambuddy's Python is never copied line by line.

## The specs

| Group | Specs |
|---|---|
| records | events-and-actions, save-print-at-start, editable-print-results, failure-reasons, grams-by-layer, spool-per-layer, stored-sliced-file, outcome-question, print-photos, print-history, print-statistics, orders-owed-prints, cost-follows-price, design-versions, [design-pictures](records/design-pictures.md), [shopping-list](records/shopping-list.md) |
| spools | slot-release-wait, wrong-material-warning, slot-write-back, filament-backup, load-unload, humidity-and-drying, pressure-advance, filament-shortfall, reorder-forecast, spool-labels, spool-import-export, colour-names, spool-search, filament-recipes, spool-history, product-line |
| control | [through-studio](control/through-studio.md), printer-commands, pause-resume-stop, speed-and-temperatures, skip-object, printer-errors, start-print, plate-clear, queue-times |
| eyes | camera, phone-alerts, lock-screen-countdown, timelapse, failure-spotting, live-details |
| upkeep | maintenance, phone-app, gcode-preview, phone-slicing |
