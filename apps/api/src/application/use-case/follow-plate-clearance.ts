import { DateTime, Effect, Option } from "effect"
import type { PlateClearanceState } from "../../domain/models/plate-clearance"
import { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"
import { PrintChange } from "../../domain/services/print-tracker"

// A print that starts puts something on the plate, from wherever it was started. An end spooled saw leaves parts on the plate, and an end it did not see leaves it not knowing.
const stateAfter = (change: PrintChange): Option.Option<PlateClearanceState> =>
	PrintChange.$match(change, {
		Started: () => Option.some<PlateClearanceState>("in_use"),
		FirstLayer: () => Option.none(),
		Finished: () => Option.some<PlateClearanceState>("not_cleared"),
		EndNotSeen: () => Option.some<PlateClearanceState>("unknown"),
	})

// Called with the changes of every printer report. Only the last change of a report counts, as it is the state the plate is left in.
export const followPlateClearance = (changes: ReadonlyArray<PrintChange>) =>
	Effect.gen(function* () {
		const last = changes.map(stateAfter).filter(Option.isSome).at(-1)

		if (last === undefined) return

		const clearances = yield* PlateClearanceRepository

		yield* clearances.record({
			state: last.value,
			clearedBy: Option.none(),
			at: yield* DateTime.nowAsDate,
			sender: "printer",
		})
	})
