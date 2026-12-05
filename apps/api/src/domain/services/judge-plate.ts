import { Array as Arr, Result } from "effect"
import type { Filament } from "../models/filament"
import type { PlateRecord } from "../models/plate"
import { distrusted, type PlateAtStart } from "../models/plate-at-start"
import { RunStart } from "../models/run-start"
import { PlateMatch } from "./match-plate"
import { SliceState, sliceState } from "./slice-state"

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

const gramsOf = (plate: PlateRecord, filaments: ReadonlyMap<string, Filament>): PlateAtStart => {
	const named = `the plate "${plate.name}"`
	const stale = () => distrusted(`the slice of ${named} was not current when the print started`)

	return SliceState.$match(sliceState(plate, filaments), {
		Unreported: () => distrusted(`spooled has no report that the slice of ${named} was current`),
		Stale: stale,
		Outdated: ({ filamentNames }) =>
			distrusted(
				`${filamentNames.join(" and ")} changed in spooled after the slice of ${named} was checked`,
			),
		Current: (): PlateAtStart => {
			if (!Arr.isReadonlyArrayNonEmpty(plate.filaments)) {
				return distrusted(`${named} lists no filament grams`)
			}

			return {
				_tag: "Trusted",
				plateName: plate.name,
				filaments: Arr.map(plate.filaments, ({ filamentKey, grams }) => ({ filamentKey, grams })),
			}
		},
	})
}

type Judged = {
	readonly match: PlateMatch
	readonly plateName: string
	readonly start: RunStart
	// Every recorded filament by key, which decides whether the slice report still holds.
	readonly filaments: ReadonlyMap<string, Filament>
}

// Decides what can be remembered of a run's plate, from the plate as it is stored now.
export const judgePlate = ({ match, plateName, start, filaments }: Judged): PlateAtStart =>
	PlateMatch.$match(match, {
		Unmatched: (): PlateAtStart => ({
			_tag: "Distrusted",
			reason: `no plate is recorded under the name "${plateName}"`,
			unknownPlate: true,
		}),
		Ambiguous: ({ designSlugs }) =>
			distrusted(`the designs ${designSlugs.join(" and ")} each have a plate named "${plateName}"`),
		Matched: ({ plate }) =>
			Result.match(unchangedSince(plate, start), {
				onFailure: distrusted,
				onSuccess: (unchanged) => gramsOf(unchanged, filaments),
			}),
	})
