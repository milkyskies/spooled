# Wait before a slot loses its spool

The owner tells spooled which spool sits in which slot of the AMS. Most spools are not Bambu's, so the printer cannot read them, and that choice exists nowhere else. Bambuddy's source describes an idle X1 Carbon that sent one false message saying a whole AMS was empty. Four saved choices were deleted at once, although no spool had moved.

With this feature, spooled holds an empty slot's spool for a short time before letting it go. The black PETG in slot 2 stays black PETG through one bad message. Pulling the spool out for real still frees it a little later.

Today spooled releases the spool on the first message that says the slot is empty, even when the owner chose it by hand.

**Status.** built · **Owns.** when a slot lets go of its spool · **Needs.** the printer connection · **Size.** small

## Decision

Proposal: hold the spool for two minutes after a slot first looks empty, and release it only if the slot still looks empty then. A spool that was really taken out stays out, so waiting costs two minutes. A false message costs the owner a choice only they can make again.

Two minutes is Bambuddy's number. Nobody has measured how long a false message lasts on an X2D.

## Behaviour

1. The printer reports that slot 2 is empty.
2. Slot 2 shows the black PETG as "checking" and keeps it.
3. The slot reports filament again within two minutes: the slot goes back to normal and nothing is recorded.
4. The slot still looks empty after two minutes: spooled releases the spool, and the slot shows empty.

The owner can release the spool at once by emptying the slot in spooled.

## Edge cases

| Situation | What happens |
|---|---|
| The slot reports a different material or colour | No wait: this is a different spool, and spooled matches it as it does today |
| The same spool comes back after the two minutes | The owner chooses it again. spooled offers the spool that was there last |
| The owner loads the spool into another slot during the wait | The new slot gets it, and the old slot is released at once |
| The owner loads another spool into the same slot during the wait | The owner's choice wins and the wait ends |
| All slots of one AMS look empty together | The same wait applies. All four choices survive a short false message |
| The connection drops during the wait | The wait stops and starts again at the first report after reconnecting. No report is not proof that a slot is empty |
| spooled restarts during the wait | The wait starts again from the next empty report |
| The slot's first report ever says empty | The owner's choice gets the same wait |
| A print ends during the wait | The grams are charged to the held spool, because it was there when the print used it |
| Filament runs out mid-print and the slot empties | The spool stays charged for what it printed, and the slot is released after the wait |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The release cannot be saved | Nothing. It is logged and tried again at the next report | The spool stays in the slot |
| The report cannot be understood | Nothing. It is logged | Everything stays as it was |

## Alternatives

- **Ask the owner before every release.** No mistake is possible, but every real spool change would need an answer.
- **Never release by itself.** Simple, but the app would show spools in slots that were emptied days ago.
- **Remember the last spool and offer it back, with no wait.** This helps after a false message, but a print that ends in between would lose its spool.

## Consequences

- A false message no longer costs the owner's choices.
- An emptied slot shows its old spool for up to two minutes.
- Checks that look at slots must treat a held spool as present.

## As built

- The wait is 2 minutes of reports. A silence of more than 30 s restarts it, which covers a dropped connection and a restart. This is stricter than the table above, where a restart starts the wait again at the next report: a restart now does the same.
- The slot stores `emptySince`. It keeps the last reported values, so the same filament coming back is not a change.
- It applies to automatic as well as manual spools.
- A report that every tray of an AMS is gone gets the same wait. The X2D sends `power_on_flag` false while it runs, so that flag cannot tell a printer shutting down from an emptied AMS. On 2026-12-04 the old rule ignored every report once all four spools were out, and slot A2 kept its spool.
- Bambu Studio refuses to name a spool on a slot that is waiting to release, because the tray is empty.
- The strip shows "Checking" while a slot waits.
- Tests prove that a gap before a print, a gap during one, a restart in a gap, a swap, and a spool taken out for good all charge the right spool once.

## Not in this feature

- Comparing the spool with what the printer says is in the slot: [wrong-material warning](wrong-material-warning.md).
- Writing the spool's name to the printer: [slot write-back](slot-write-back.md).

## How we know it works

- One empty message followed by a normal one changes nothing.
- Empty messages for longer than two minutes release the spool once.
- A lost connection during the wait never releases a spool.
- On the real X2D: pull a spool out for a minute and put it back, then pull it out and leave it.

## Open

- Does the X2D send false empty messages? Not seen on ours.
- Is two minutes short enough when the owner swaps spools by hand? The owner decides.

## Sources

- Bambuddy: backend/app/services/slot_unlink_grace.py
- spooled: apps/api/src/domain/services/compare-trays.ts, apps/api/src/application/use-case/apply-tray-report.ts
