import { Option } from "effect"
import type { Filament } from "../models/filament"
import type { ListedPrinterSlot } from "../models/printer-slot"
import { SlotMismatch } from "../models/slot-mismatch"
import { deltaE76 } from "./colour-distance"
import { materialOfTray } from "./match-tray"

// Two colours this far apart are plainly different filament. The printer's colour is rounded, and a tray set by hand can be a shade off, so a smaller difference says nothing.
export const clearlyApart = 40

const other = "OTHER"

const mismatchOf = (slot: ListedPrinterSlot, filament: Filament): Option.Option<SlotMismatch> => {
	const reportedMaterial = Option.filter(slot.reportedMaterial, (name) => name.length > 0)
	const wanted = Option.map(reportedMaterial, (name) => materialOfTray(name, slot.reportedPresetId))
	const common = { slot: slot.slot, filamentKey: filament.key, filamentName: filament.name }

	// A filament recorded as OTHER stands in for any material, as it does when a tray is matched.
	if (
		Option.isSome(wanted) &&
		Option.isSome(reportedMaterial) &&
		wanted.value !== filament.material &&
		filament.material !== other
	) {
		return Option.flatMap(slot.spoolId, (spoolId) =>
			Option.some(
				new SlotMismatch({
					...common,
					spoolId,
					reason: "material",
					reported: reportedMaterial.value,
					recorded: filament.material,
				}),
			),
		)
	}

	if (Option.isSome(slot.reportedColourHex) && Option.isSome(filament.colourHex)) {
		const reported = slot.reportedColourHex.value
		const recorded = filament.colourHex.value

		if (deltaE76(reported, recorded) >= clearlyApart) {
			return Option.map(
				slot.spoolId,
				(spoolId) => new SlotMismatch({ ...common, spoolId, reason: "colour", reported, recorded }),
			)
		}
	}

	return Option.none()
}

// The slots whose spool is not the filament the printer reports. A slot with no spool, one the printer has not described, and one that looks empty (its spool is only held for a while) have nothing to compare.
export const slotMismatches = (
	slots: ReadonlyArray<ListedPrinterSlot>,
	filaments: ReadonlyArray<Filament>,
): ReadonlyArray<SlotMismatch> => {
	const byKey = new Map(filaments.map((filament) => [filament.key, filament]))

	return slots.flatMap((slot) => {
		if (Option.isSome(slot.emptySince) || Option.isNone(slot.reportedAt)) return []

		return Option.flatMap(slot.filamentKey, (key) =>
			Option.flatMap(Option.fromUndefinedOr(byKey.get(key)), (filament) =>
				mismatchOf(slot, filament),
			),
		).pipe(Option.toArray)
	})
}

// One sentence for each mismatch, for the strip and the alert.
export const describeMismatch = (mismatch: SlotMismatch): string => {
	switch (mismatch.reason) {
		case "material":
			return `${mismatch.slot} reports ${mismatch.reported}, and its spool is ${mismatch.filamentName} (${mismatch.recorded}).`
		case "colour":
			return `${mismatch.slot} reports ${mismatch.reported}, and its spool is ${mismatch.filamentName} (${mismatch.recorded}).`
		default: {
			const _exhaustive: never = mismatch.reason

			return _exhaustive
		}
	}
}
