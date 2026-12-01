import { Array as Arr, Option, Result } from "effect"
import type { PlateRecord } from "../models/plate"
import { distrusted, type PlateAtStart } from "../models/plate-at-start"
import { RunStart } from "../models/run-start"
import { PlateMatch } from "./match-plate"

// The printer's clock may run behind or ahead of the server's, so a plate changed this close to a start the printer gave proves nothing.
const printerClockToleranceMs = 5 * 60_000

// A stored plate holds the grams of the start only if nothing about it changed since then.
const unchangedSince = (
	plate: PlateRecord,
	start: RunStart,
): Result.Result<PlateRecord, string> => {
	const named = `the plate "${plate.name}"`
	const changedBy = (latest: Date, reason: string) =>
		plate.updatedAt <= latest ? Result.succeed(plate) : Result.fail(reason)

	return RunStart.$match(start, {
		Seen: ({ at }) => changedBy(at, `${named} was changed after this print started`),
		Reported: ({ at }) =>
			changedBy(
				new Date(at.getTime() - printerClockToleranceMs),
				`spooled did not see this print start, and ${named} was not last changed clearly before the start the printer gave`,
			),
		Unknown: () =>
			Result.fail(
				`spooled did not see this print start and the printer gave no start time, so ${named} may have been sliced again since`,
			),
	})
}

const gramsOf = (plate: PlateRecord): PlateAtStart => {
	const named = `the plate "${plate.name}"`

	if (Option.isNone(plate.slice)) {
		return distrusted(`spooled has no report that the slice of ${named} was current`)
	}

	if (!plate.slice.value.current) {
		return distrusted(`the slice of ${named} was not current when the print started`)
	}

	if (!Arr.isReadonlyArrayNonEmpty(plate.filaments)) {
		return distrusted(`${named} lists no filament grams`)
	}

	return {
		_tag: "Trusted",
		plateName: plate.name,
		filaments: Arr.map(plate.filaments, ({ filamentKey, grams }) => ({ filamentKey, grams })),
	}
}

// Decides what can be remembered of a run's plate, from the plate as it is stored now.
export const judgePlate = (match: PlateMatch, plateName: string, start: RunStart): PlateAtStart =>
	PlateMatch.$match(match, {
		Unmatched: () => distrusted(`no plate is recorded under the name "${plateName}"`),
		Ambiguous: ({ designSlugs }) =>
			distrusted(`the designs ${designSlugs.join(" and ")} each have a plate named "${plateName}"`),
		Matched: ({ plate }) =>
			Result.match(unchangedSince(plate, start), {
				onFailure: distrusted,
				onSuccess: gramsOf,
			}),
	})
