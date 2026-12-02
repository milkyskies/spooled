import { Array as Arr, Effect, Option } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import type { RunRecord } from "../../domain/models/running-print"
import { SlotLine } from "../../domain/models/slot-line"
import { alertKeys } from "../../domain/services/alert-keys"
import { describeSlotLine } from "../../domain/services/slot-lines"
import { raiseAlert } from "./raise-alert"
import { readRunSlotLines } from "./read-run-slot-lines"

// A line that says the check could not run is not news, so only a shortfall is announced. The alert is off until the owner switches the event on.
export const alertFilamentShort = (run: RunRecord) =>
	Effect.gen(function* () {
		const lines = (yield* readRunSlotLines(run))
			.filter((line) => !SlotLine.guards.Unknown(line))
			.flatMap((line) => Option.toArray(describeSlotLine(line)))

		if (!Arr.isArrayNonEmpty(lines)) return

		yield* raiseAlert({
			event: "filamentShort",
			key: alertKeys.short(run.printerJobId),
			subject: AlertSubject.cases.FilamentShort.make({ plate: run.plateName, lines }),
		})
	}).pipe(Effect.withSpan("alertFilamentShort"))
