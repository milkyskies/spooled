import { Data, Option } from "effect"
import type { PrinterSlot, SlotName, TrayValues } from "../models/printer-slot"
import { type AmsReport, TrayReport } from "../models/tray-report"

export type TrayChange = Data.TaggedEnum<{
	// The tray holds no filament now, so the slot holds no spool.
	Emptied: { readonly slot: SlotName; readonly values: TrayValues }
	// The tray reports other filament than before, so the slot needs a new match.
	Changed: { readonly slot: SlotName; readonly values: TrayValues }
	// The first report of a slot someone had already loaded. Nothing is known to have changed, so the choice stays.
	FirstSeen: { readonly slot: SlotName; readonly values: TrayValues; readonly stored: PrinterSlot }
	// The tray reports the filament it reported before the slot looked empty, so the spool stays and the wait ends.
	Resumed: { readonly slot: SlotName; readonly values: TrayValues; readonly stored: PrinterSlot }
}>
export const TrayChange = Data.taggedEnum<TrayChange>()

const noValues: TrayValues = {
	material: Option.none(),
	colourHex: Option.none(),
	presetId: Option.none(),
}

export const reportedValues = (slot: PrinterSlot): TrayValues => ({
	material: slot.reportedMaterial,
	colourHex: slot.reportedColourHex,
	presetId: slot.reportedPresetId,
})

const sameField = (one: Option.Option<string>, other: Option.Option<string>) =>
	Option.getOrNull(one) === Option.getOrNull(other)

const sameValues = (one: TrayValues, other: TrayValues) =>
	sameField(one.material, other.material) &&
	sameField(one.colourHex, other.colourHex) &&
	sameField(one.presetId, other.presetId)

const compare = (
	report: TrayReport,
	stored: PrinterSlot | undefined,
): Option.Option<TrayChange> => {
	const known = Option.fromNullishOr(stored).pipe(
		Option.filter((slot) => Option.isSome(slot.reportedAt)),
		Option.map(reportedValues),
	)
	const values: Option.Option<TrayValues> = TrayReport.$match(report, {
		Empty: () => Option.some(noValues),
		Filled: (filled) => {
			// Without an earlier report to complete it, a message that omits the material says too little.
			if (Option.isNone(known) && filled.material === undefined) return Option.none()

			const before = Option.getOrElse(known, () => noValues)

			return Option.some({
				material: filled.material ?? before.material,
				colourHex: filled.colourHex ?? before.colourHex,
				presetId: filled.presetId ?? before.presetId,
			})
		},
	})

	if (Option.isNone(values)) return Option.none()

	const change = { slot: report.slot, values: values.value }

	// A repeated report changes nothing, so a restart never undoes a manual choice.
	if (Option.exists(known, (before) => sameValues(before, values.value))) {
		return stored !== undefined && report._tag === "Filled" && Option.isSome(stored.emptySince)
			? Option.some(TrayChange.Resumed({ ...change, stored }))
			: Option.none()
	}

	if (report._tag === "Empty") return Option.some(TrayChange.Emptied(change))

	if (Option.isNone(known) && stored !== undefined && Option.isSome(stored.spoolId)) {
		return Option.some(TrayChange.FirstSeen({ ...change, stored }))
	}

	return Option.some(TrayChange.Changed(change))
}

// The slots a report changes, ordered by slot name.
export const compareTrays = (
	stored: ReadonlyArray<PrinterSlot>,
	{ trays, vacated }: AmsReport,
): ReadonlyArray<TrayChange> => {
	const bySlot = new Map(stored.map((slot) => [slot.slot, slot]))
	const emptied = vacated
		.filter((slot) => bySlot.has(slot))
		.map((slot) => TrayReport.Empty({ slot }))

	return [...trays, ...emptied]
		.sort((one, other) => one.slot.localeCompare(other.slot))
		.flatMap((report) => Option.toArray(compare(report, bySlot.get(report.slot))))
}
