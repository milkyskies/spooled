import { Array as Arr, Option, Result } from "effect"
import type { PlateAtStart } from "../models/plate-at-start"
import type { ListedPrinterSlot } from "../models/printer-slot"
import type { SpoolId } from "../models/spool"
import type { FilamentKey, PositiveGrams } from "../models/values"
import { isUsedTray, type LoadedSpool, spoolOfTray } from "./spool-of-tray"

type TrustedPlate = Extract<PlateAtStart, { readonly _tag: "Trusted" }>

export type PlateCharge = {
	readonly spoolId: SpoolId
	// What one whole run of the plate uses of the spool's filament.
	readonly grams: typeof PositiveGrams.Type
}

// The plate does not say which slicer filament is which, so each of its filaments needs exactly one used tray that holds it.
const spoolHolding = (
	filamentKey: FilamentKey,
	loaded: ReadonlyArray<LoadedSpool>,
): Result.Result<SpoolId, string> => {
	const holding = loaded.filter((spool) => Option.contains(spool.filamentKey, filamentKey))
	const [first, second] = holding

	if (first === undefined) {
		return Result.fail(
			`The plate lists ${filamentKey}, which no tray the print used is known to hold.`,
		)
	}

	if (second !== undefined) {
		const places = holding.map(({ slot }) => slot).join(" and ")

		return Result.fail(
			`The trays ${places} each hold ${filamentKey}, so the plate's grams cannot be divided between them.`,
		)
	}

	return Result.succeed(first.spoolId)
}

// Matches the plate's filaments to the spools in the trays the print used. Anything that does not match fails the whole plate, with every reason.
export const platePerSpool = (
	plate: TrustedPlate,
	trayMapping: Option.Option<ReadonlyArray<number>>,
	slots: ReadonlyArray<ListedPrinterSlot>,
): Result.Result<ReadonlyArray<PlateCharge>, ReadonlyArray<string>> => {
	const codes = Arr.dedupe(Option.getOrElse(trayMapping, () => []).filter(isUsedTray))

	if (codes.length === 0) return Result.fail(["The printer reported no tray for this print."])

	const [loaded, unloaded] = Arr.partition(codes, (code) =>
		spoolOfTray(slots, code).pipe(Result.mapError((failure) => `The print ${failure}.`)),
	)
	const listed = new Set(plate.filaments.map(({ filamentKey }) => filamentKey))
	const strangers = loaded.flatMap(({ slot, filamentKey }) =>
		Option.match(filamentKey, {
			onNone: () => [`The filament of the spool in ${slot} is not known.`],
			onSome: (key) =>
				listed.has(key) ? [] : [`The slot ${slot} holds ${key}, which the plate does not list.`],
		}),
	)
	const [charges, unheld] = Arr.partition(plate.filaments, ({ filamentKey, grams }) =>
		spoolHolding(filamentKey, loaded).pipe(Result.map((spoolId) => ({ spoolId, grams }))),
	)
	// An empty slot already explains why a filament of the plate has no tray.
	const problems = [...unloaded, ...strangers, ...(unloaded.length > 0 ? [] : unheld)]

	if (problems.length > 0) return Result.fail(problems)

	return Result.succeed(charges)
}
