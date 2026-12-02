# Warn when a spool does not match its slot

The owner tells spooled which spool sits in which slot, and the printer reports what each slot holds: a material, a colour and a filament preset. The two can disagree. A roll of PETG can be recorded in a slot that the printer says holds PLA. Every later print from that slot is then charged to the wrong spool, and a print that really draws PLA is recorded as PETG.

With this feature, spooled compares the spool's material with the slot's reported material at the moment someone puts the spool into the slot, and asks before saving when they differ. Example: the owner picks the black PETG for slot 2, the printer says slot 2 holds PLA, and the phone asks "Slot 2 reports PLA. This spool is PETG. Put it in anyway?" Bambuddy asks the same question before it assigns a spool, and it adds that the slot is going to be rewritten. spooled writes nothing to the printer today, so that second sentence belongs to [slot write-back](slot-write-back.md).

Today spooled saves any choice without comparing. The automatic match from the printer's report cannot disagree, because it picks spools of the reported material. Only a manual choice, from the phone or from an assistant, can.

**Status.** built differently: a standing warning, not a question on loading · **Owns.** the comparison of a spool with a slot and the question that follows · **Needs.** nothing, and it is better with the printer connection · **Size.** small

## Decision

Proposal: ask when the spool's material and the slot's reported material are different materials, and let the owner go ahead with one tap. The owner knows the printer's screen may simply be out of date, so the question never blocks.

Three outcomes, as Bambuddy has them:

- Same material: no question.
- Same family with a different finish or reinforcement, such as PETG and PETG-CF: a short question.
- Different material, such as PETG and PLA: a clear question that names both materials and the slot.

Colour and preset are not compared. Bambuddy stopped asking about a preset difference alone because the question added friction and nothing else. Colour is already compared by the automatic match.

## Behaviour

1. The owner picks a spool for a slot on the phone.
2. spooled looks at the slot's last report. A slot with no report, or one that reports no material, gives no question.
3. With a mismatch, the phone shows the question with two buttons: "Put it in" and "Cancel". Nothing is saved before an answer.
4. After "Put it in", the slot holds the spool as a manual choice. The slot keeps a note that the owner overrode a mismatch, shown on the slot until the printer's report agrees with the spool or the spool leaves.
5. An assistant that calls the tool gets a refusal that names both materials and the slot. It must ask the owner, and repeat the call with the owner's approval stated.

## Edge cases

| Situation | What happens |
|---|---|
| The slot reports a material but no preset | The material alone is compared |
| The slot holds a spool nobody named on the printer | No material to compare, so no question |
| The slot is empty according to the printer | No question. The spool is saved, and the slot's wait rules in [slot release wait](slot-release-wait.md) apply |
| The report is old because the connection dropped | The comparison uses the last report and the question says how old it is. The owner can still go ahead |
| The owner changed the slot on the printer's screen a moment ago | The next report replaces the old one. Until then the question may be wrong, and "Put it in" is the fix |
| Two phones, or a phone and an assistant, pick different spools for one slot | The later save wins, as today. Each save runs its own comparison |
| An assistant repeats the call after the owner approved | The save goes through and the override note is recorded |
| The printer reports a different material later than the owner's choice | The existing match starts again as it does today. This feature does not change it |
| A support material such as PLA-S is reported | It is compared as the support material it is, using the mapping spooled already uses to match trays |
| The spool's filament has an unusual material, recorded as other | It never matches a reported material, so the question is asked, and the answer is stored with the override note |
| The server restarts between the question and the answer | The question belongs to the phone. The next tap runs the comparison again against the stored report |
| The owner taps "Put it in" twice | The second save changes nothing |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The save fails after the answer | "Could not save. Nothing changed." | The slot keeps its earlier spool |
| The slot was never reported | Nothing | The spool is saved without a comparison |

## Alternatives

- **Refuse a mismatch outright.** Safe, but the printer's screen is sometimes wrong or old, and the owner would have no way to proceed.
- **Compare silently and only mark the slot.** The owner sees it after the print, which is too late.
- **Also ask about colour.** Colour reports are noisy: some firmware turns lowercase colour letters into zeros (Bambuddy's issue 2987). It would cry wolf.

## Consequences

- A wrong choice costs one tap now, not a wrongly charged print later.
- An override leaves a visible note, so a later wrong charge can be traced.
- The question needs the slot's last report to be kept with its time, which spooled already stores.

## As built

The owner chose a continuous warning over the question on loading.

- A slot whose spool does not match what the printer reports shows the difference on the Now strip, and clears when the two agree.
- Material is compared, then colour (CIELAB ΔE76 of 40 or more). A filament recorded as `OTHER` stands in for any material.
- A slot that waits after looking empty is not compared.
- An alert, off by default, announces each mismatch once after a tray report that changed a slot.
- The question on loading, the refusal for assistants and the override note are not built.

## Not in this feature

- A plate sliced for one material and loaded with another. Bambuddy's issues 3797 (open) and 3733 (fixed) show prints sliced for the wrong filament. That is a check on the plate and its mapped slots, in the ready-to-print checks, and it is not decided here.
- Rewriting the slot on the printer: [slot write-back](slot-write-back.md).
- Releasing a slot's spool: [slot release wait](slot-release-wait.md).

## How we know it works

- Same material gives no question. PETG against PETG-CF gives the short one. PETG against PLA gives the clear one.
- A slot with no report, or no material, gives none.
- An assistant is refused without approval and accepted with it.
- On the real X2D: report a PLA spool in slot 1, then pick a PETG spool for slot 1.

## Open

- Should an override note disappear on its own when the printer's report agrees? The owner decides.
- Should the question appear when the owner loads a spool on the printer's screen and spooled matches it automatically to a different spool of that material? Not seen to be needed.

## Sources

- Bambuddy: frontend/src/utils/assignMismatch.ts, CHANGELOG entries for issues 1047, 1552 and 2987
- spooled: apps/api/src/application/use-case/load-spool.ts, apps/api/src/domain/services/match-tray.ts, docs/data-model-phase-2.md part G
