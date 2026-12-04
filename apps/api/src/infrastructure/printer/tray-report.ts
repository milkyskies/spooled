import { Option, Result, Schema } from "effect"
import type { SlotName } from "../../domain/models/printer-slot"
import { type AmsReport, type NozzleRange, TrayReport } from "../../domain/models/tray-report"
import { slotOfTray } from "../../domain/services/spool-of-tray"

const Raw = Schema.Record(Schema.String, Schema.Unknown)
type Raw = typeof Raw.Type

// Firmware sends ids as either a number or a string.
const Numeric = Schema.Union([Schema.Finite, Schema.FiniteFromString])
// One bit for each unit or tray, written in hexadecimal.
const Bits = Schema.String.check(Schema.isPattern(/^[0-9a-fA-F]+$/u))

const decodeRaw = Schema.decodeUnknownOption(Raw)
const decodeList = Schema.decodeUnknownOption(Schema.Array(Schema.Unknown))
const decodeNumber = Schema.decodeUnknownOption(Numeric)
const decodeString = Schema.decodeUnknownOption(Schema.String)
const decodeBits = Schema.decodeUnknownOption(Bits)

const objects = (value: unknown): ReadonlyArray<Raw> =>
	Option.getOrElse(decodeList(value), () => []).flatMap((item) => Option.toArray(decodeRaw(item)))

const bits = (value: unknown) =>
	decodeBits(value).pipe(Option.map((hex) => Number.parseInt(hex, 16)))

const isSet = (mask: number, bit: number) => Math.floor(mask / 2 ** bit) % 2 === 1

// Where a unit and its trays sit in the two masks. An AMS HT holds one tray and packs its bits after the four regular units.
const units = [
	...[0, 1, 2, 3].map((id) => ({ id, unitBit: id, firstTrayBit: id * 4, trays: [0, 1, 2, 3] })),
	...[0, 1, 2, 3, 4, 5, 6, 7].map((ht) => ({
		id: 128 + ht,
		unitBit: 4 + ht,
		firstTrayBit: 16 + ht,
		trays: [0],
	})),
]

const slotAt = (unit: number, tray: number): Option.Option<SlotName> =>
	Result.getSuccess(slotOfTray(unit * 256 + tray))

const present = (trayBits: Option.Option<number>, unit: number, tray: number) =>
	Option.flatMap(trayBits, (mask) =>
		Option.fromNullishOr(units.find((known) => known.id === unit)).pipe(
			Option.map((known) => isSet(mask, known.firstTrayBit + tray)),
		),
	)

const text = (value: unknown): Option.Option<Option.Option<string>> =>
	decodeString(value).pipe(
		Option.map((raw) => Option.liftPredicate(raw.trim(), (trimmed) => trimmed.length > 0)),
	)

// The printer writes a colour as RRGGBBAA, and an alpha of zero when no colour is set.
const colour = (raw: string): Option.Option<string> =>
	Option.fromNullishOr(raw.match(/^([0-9a-f]{6})([0-9a-f]{2})?$/iu)).pipe(
		Option.filter((match) => match[2] !== "00"),
		Option.flatMapNullishOr((match) => match[1]),
		Option.map((rgb) => `#${rgb.toLowerCase()}`),
	)

// The printer writes both temperatures as strings, and 0 for a tray nobody has named.
const nozzleRangeOf = (tray: Raw): Option.Option<Option.Option<NozzleRange>> => {
	if (tray.nozzle_temp_min === undefined && tray.nozzle_temp_max === undefined) return Option.none()

	const range = Option.all({
		minC: decodeNumber(tray.nozzle_temp_min),
		maxC: decodeNumber(tray.nozzle_temp_max),
	}).pipe(Option.filter(({ minC, maxC }) => minC > 0 && maxC > 0))

	return Option.some(range)
}

type Fields = Omit<Extract<TrayReport, { _tag: "Filled" }>, "_tag" | "slot">

// Only the fields this tray object carries.
const fieldsOf = (tray: Raw): Fields => {
	const material = text(tray.tray_type)
	const colourHex = text(tray.tray_color).pipe(Option.map(Option.flatMap(colour)))
	const presetId = text(tray.tray_info_idx)
	const nozzleRange = nozzleRangeOf(tray)

	return {
		...(Option.isSome(material) ? { material: material.value } : {}),
		...(Option.isSome(colourHex) ? { colourHex: colourHex.value } : {}),
		...(Option.isSome(presetId) ? { presetId: presetId.value } : {}),
		...(Option.isSome(nozzleRange) ? { nozzleRange: nozzleRange.value } : {}),
	}
}

// An empty material keeps a tray with an unnamed spool apart from an empty tray, so that taking the spool out counts as a change.
const unnamed = Option.some("")

const isBlankMaterial = ({ material }: Fields) => material !== undefined && Option.isNone(material)

// A message with only an id and a state describes the whole tray in a full report, and no filament field at all in a partial one.
const amsTray = (
	slot: SlotName,
	tray: Raw,
	isPresent: Option.Option<boolean>,
	isFull: boolean,
): Option.Option<TrayReport> => {
	const empty = Option.some(TrayReport.Empty({ slot }))

	if (Option.contains(isPresent, false)) return empty

	const fields = fieldsOf(tray)

	if (Object.keys(fields).length === 0) {
		if (!isFull) return Option.none()

		if (Option.isNone(isPresent)) return empty

		return Option.some(
			TrayReport.Filled({
				slot,
				material: unnamed,
				colourHex: Option.none(),
				presetId: Option.none(),
			}),
		)
	}

	if (!isBlankMaterial(fields)) return Option.some(TrayReport.Filled({ slot, ...fields }))

	// With no presence bit to go by, a blank material is how a tray reports that it is empty.
	if (Option.isNone(isPresent)) return empty

	return Option.some(TrayReport.Filled({ slot, ...fields, material: unnamed }))
}

const amsReport = (value: unknown, isFull: boolean): AmsReport => {
	const ams = Option.getOrElse(decodeRaw(value), (): Raw => ({}))
	const trayBits = bits(ams.tray_exist_bits)
	const unitBits = bits(ams.ams_exist_bits)

	// A printer shutting down can report every tray as gone, which would undo every choice.
	if (Option.contains(trayBits, 0) && ams.power_on_flag === false) {
		return { trays: [], vacated: [] }
	}

	const trays = objects(ams.ams).flatMap((unit) =>
		objects(unit.tray).flatMap((tray) =>
			Option.all({ unitId: decodeNumber(unit.id), trayId: decodeNumber(tray.id) }).pipe(
				Option.flatMap(({ unitId, trayId }) =>
					Option.flatMap(slotAt(unitId, trayId), (slot) =>
						amsTray(slot, tray, present(trayBits, unitId, trayId), isFull),
					),
				),
				Option.toArray,
			),
		),
	)
	const listed = new Set(trays.map((tray) => tray.slot))
	// A unit that is not connected keeps its slots, because its spools have not left it.
	const vacated = units
		.filter((unit) =>
			Option.match(unitBits, {
				onNone: () => true,
				onSome: (mask) => isSet(mask, unit.unitBit),
			}),
		)
		.flatMap((unit) =>
			unit.trays
				.filter((tray) => Option.contains(present(trayBits, unit.id, tray), false))
				.flatMap((tray) => Option.toArray(slotAt(unit.id, tray))),
		)
		.filter((slot) => !listed.has(slot))

	return { trays, vacated }
}

// An external holder has no sensor, so a blank material is all it can say about holding nothing.
const holderTray = (slot: SlotName, tray: Raw, isFull: boolean): Option.Option<TrayReport> => {
	const fields = fieldsOf(tray)
	const hasFields = Object.keys(fields).length > 0

	if (isBlankMaterial(fields) || (!hasFields && isFull)) {
		return Option.some(TrayReport.Empty({ slot }))
	}

	return hasFields ? Option.some(TrayReport.Filled({ slot, ...fields })) : Option.none()
}

// A dual nozzle printer lists its holders in vir_slot, with ids 255 and 254. Other printers send their one holder as vt_tray.
const holderReports = (print: Raw, isFull: boolean): ReadonlyArray<TrayReport> => {
	const listed = objects(print.vir_slot).flatMap((tray) =>
		decodeNumber(tray.id).pipe(
			Option.flatMap((id) => slotAt(id, 0)),
			Option.flatMap((slot) => holderTray(slot, tray, isFull)),
			Option.toArray,
		),
	)

	if (print.vir_slot !== undefined) return listed

	return decodeRaw(print.vt_tray).pipe(
		Option.flatMap((tray) =>
			Option.flatMap(slotAt(255, 0), (slot) => holderTray(slot, tray, isFull)),
		),
		Option.toArray,
	)
}

// None for a message that says nothing about any tray.
export const decodeTrays = (print: Raw): Option.Option<AmsReport> => {
	// The printer marks a full report with 0 and one that carries only changes with 1.
	const isFull = print.msg === 0
	const { trays, vacated } = amsReport(print.ams, isFull)
	const report = { trays: [...trays, ...holderReports(print, isFull)], vacated }

	return report.trays.length > 0 || vacated.length > 0 ? Option.some(report) : Option.none()
}
