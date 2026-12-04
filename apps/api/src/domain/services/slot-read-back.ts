import { Data, Option } from "effect"
import type { DriverFailure } from "../models/driver-failure"
import type { SlotReading, SlotWanted } from "../models/slot-read-back"
import type { StudioSlot } from "../models/studio-slot"

export type ReadBackVerdict = Data.TaggedEnum<{
	Confirmed: {}
	Failed: { readonly failure: DriverFailure }
	// The report does not show the setting yet. A partial report can lag, so only the end of the window turns this into a failure.
	Waiting: {}
}>
export const ReadBackVerdict = Data.taggedEnum<ReadBackVerdict>()

// The printer writes a lost colour as 00000000, which reads as no colour, and some firmware as plain black.
const zeroColour = "#000000"

const sameText = (one: string, other: string) => one.toLowerCase() === other.toLowerCase()

const differs = <A>(
	wanted: Option.Option<A>,
	reported: Option.Option<A>,
	same: (a: A, b: A) => boolean,
) => Option.isSome(wanted) && Option.isSome(reported) && !same(wanted.value, reported.value)

const sameNumber = (a: number, b: number) => a === b

const temperaturesDiffer = (wanted: SlotWanted, reading: SlotReading) =>
	differs(wanted.nozzleMinC, reading.nozzleMinC, sameNumber) ||
	differs(wanted.nozzleMaxC, reading.nozzleMaxC, sameNumber)

const showsFilament = (wanted: SlotWanted, reading: SlotReading) =>
	Option.exists(reading.filamentId, (id) => sameText(id, wanted.filamentId)) &&
	!differs(wanted.material, reading.material, sameText)

// The slot already reports the filament spooled would write, so a write would change nothing. Unlike the read-back, a material spooled knows must be reported, not merely not contradicted.
export const reportShows = (wanted: SlotWanted, reading: SlotReading) =>
	Option.exists(reading.filamentId, (id) => sameText(id, wanted.filamentId)) &&
	Option.match(wanted.material, {
		onNone: () => true,
		onSome: (material) => Option.exists(reading.material, (each) => sameText(each, material)),
	})

const lostColour = (before: Option.Option<SlotReading>, reading: SlotReading) =>
	Option.exists(
		Option.flatMap(before, ({ colourHex }) => colourHex),
		(colour) => !sameText(colour, zeroColour),
	) && Option.getOrElse(reading.colourHex, () => zeroColour) === zeroColour

const valuesOf = (reading: SlotReading) => ({
	material: Option.getOrElse(reading.material, () => "none"),
	colour: Option.getOrElse(reading.colourHex, () => "none"),
	filamentId: Option.getOrElse(reading.filamentId, () => "none"),
	nozzleRange: rangeWords(reading.nozzleMinC, reading.nozzleMaxC),
})

const wantedOf = (wanted: SlotWanted) => ({
	wantedMaterial: Option.getOrElse(wanted.material, () => "not compared"),
	wantedFilamentId: wanted.filamentId,
	wantedNozzleRange: rangeWords(wanted.nozzleMinC, wanted.nozzleMaxC),
})

const rangeWords = (minC: Option.Option<number>, maxC: Option.Option<number>) =>
	Option.match(Option.all({ minC, maxC }), {
		onNone: () => "none",
		onSome: (range) => `${range.minC}–${range.maxC} °C`,
	})

const filamentWords = (reading: SlotReading) =>
	Option.getOrElse(
		Option.orElse(reading.material, () => reading.filamentId),
		() => "no filament",
	)

const lookAtSlot = (slot: StudioSlot) =>
	`Look at ${slot} on the printer's screen; if it still shows the old filament, set it again`

export type SlotWrite = {
	readonly slot: StudioSlot
	readonly preset: string
	readonly wanted: SlotWanted
	readonly before: Option.Option<SlotReading>
}

// Judges one report that arrived after the write began. The filament id and material settle it; a colour that came back zeroed fails it at once, because waiting will not bring the colour back.
export const judgeReading = (write: SlotWrite, reading: SlotReading): ReadBackVerdict => {
	if (!showsFilament(write.wanted, reading)) return ReadBackVerdict.Waiting()

	if (temperaturesDiffer(write.wanted, reading)) return ReadBackVerdict.Waiting()

	if (lostColour(write.before, reading))
		return ReadBackVerdict.Failed({
			failure: {
				kind: "SlotColourLost",
				message: `${write.slot} took ${write.preset}, but its colour came back as ${Option.getOrElse(reading.colourHex, () => "000000").replace("#", "")}`,
				retry: "after-fix",
				fix: `Set ${write.slot}'s colour on the printer's screen or in Studio's AMS Materials Setting`,
				detail: {
					...valuesOf(reading),
					colourBefore: Option.getOrElse(
						Option.flatMap(write.before, ({ colourHex }) => colourHex),
						() => "none",
					),
				},
			},
		})

	return ReadBackVerdict.Confirmed()
}

// Names why the write failed when the window closed, by the last report since it began.
export const giveUp = (write: SlotWrite, reported: Option.Option<SlotReading>): DriverFailure => {
	if (Option.isNone(reported))
		return {
			kind: "NotConfirmed",
			message: `The printer sent no report of ${write.slot} after Studio set it to ${write.preset}`,
			retry: "safe",
			fix: lookAtSlot(write.slot),
		}

	const reading = reported.value
	const detail = { ...valuesOf(reading), ...wantedOf(write.wanted) }

	if (!showsFilament(write.wanted, reading)) {
		const kept = Option.exists(
			write.before,
			(before) =>
				Option.getOrNull(before.filamentId) === Option.getOrNull(reading.filamentId) &&
				Option.getOrNull(before.material) === Option.getOrNull(reading.material),
		)

		if (kept)
			return {
				kind: "SlotUnchanged",
				message: `The printer kept ${filamentWords(reading)} in ${write.slot}`,
				retry: "safe",
				fix: lookAtSlot(write.slot),
				detail,
			}

		return {
			kind: "SlotWrongFilament",
			message: `${write.slot} came back as ${filamentWords(reading)}, not ${write.preset}`,
			retry: "safe",
			fix: lookAtSlot(write.slot),
			detail,
		}
	}

	if (temperaturesDiffer(write.wanted, reading))
		return {
			kind: "SlotTemperaturesDiffer",
			message: `${write.slot} took ${write.preset} with ${detail.nozzleRange}, not ${detail.wantedNozzleRange}`,
			retry: "after-fix",
			fix: "Sync spooled's presets to Studio so the preset carries spooled's limits, then set the slot again",
			detail,
		}

	return {
		kind: "NotConfirmed",
		message: `The printer did not report ${write.slot} as ${write.preset} in time`,
		retry: "safe",
		fix: lookAtSlot(write.slot),
		detail,
	}
}
