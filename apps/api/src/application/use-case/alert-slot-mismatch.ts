import { Array as Arr, Effect } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import { alertKeys } from "../../domain/services/alert-keys"
import { describeMismatch } from "../../domain/services/slot-mismatch"
import { getSlotMismatches } from "./get-slot-mismatches"
import { raiseAlert } from "./raise-alert"

// One alert for each mismatch, keyed by the slot, the spool and what the printer reports, so the same mismatch is announced once. The alert is off until the owner switches the event on.
export const alertSlotMismatch = Effect.gen(function* () {
	for (const mismatch of yield* getSlotMismatches) {
		yield* raiseAlert({
			event: "slotMismatch",
			key: alertKeys.mismatch(mismatch.slot, mismatch.spoolId, mismatch.reported),
			subject: AlertSubject.cases.SlotMismatch.make({
				lines: Arr.make(describeMismatch(mismatch)),
			}),
		})
	}
}).pipe(Effect.withSpan("alertSlotMismatch"))
