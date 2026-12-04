import { Context, Effect, HashMap, Layer, Option, Ref } from "effect"
import type { SlotName } from "../models/printer-slot"
import { SlotReading } from "../models/slot-read-back"
import { type AmsReport, TrayReport } from "../models/tray-report"

// The latest report of each slot, kept in memory with the time it arrived. The stored slots change only when a value changes, so a slot-set that leaves the values as they were is told apart from silence only here.
export class TrayReadings extends Context.Service<
	TrayReadings,
	{
		readonly record: (report: AmsReport, at: Date) => Effect.Effect<void>
		readonly latest: (slot: SlotName) => Effect.Effect<Option.Option<SlotReading>>
	}
>()("TrayReadings") {}

export const emptyAt = (at: Date) =>
	new SlotReading({
		material: Option.none(),
		colourHex: Option.none(),
		filamentId: Option.none(),
		nozzleMinC: Option.none(),
		nozzleMaxC: Option.none(),
		at,
	})

// A field a partial report leaves out keeps the value an earlier report gave it.
export const readingAfter = (
	before: Option.Option<SlotReading>,
	report: TrayReport,
	at: Date,
): SlotReading =>
	TrayReport.$match(report, {
		Empty: () => emptyAt(at),
		Filled: (filled) => {
			const kept = Option.getOrElse(before, () => emptyAt(at))
			const range = filled.nozzleRange

			return new SlotReading({
				material: filled.material ?? kept.material,
				colourHex: filled.colourHex ?? kept.colourHex,
				filamentId: filled.presetId ?? kept.filamentId,
				nozzleMinC: range === undefined ? kept.nozzleMinC : Option.map(range, ({ minC }) => minC),
				nozzleMaxC: range === undefined ? kept.nozzleMaxC : Option.map(range, ({ maxC }) => maxC),
				at,
			})
		},
	})

export const TrayReadingsLive = Layer.effect(
	TrayReadings,
	Effect.gen(function* () {
		const held = yield* Ref.make(HashMap.empty<SlotName, SlotReading>())

		return TrayReadings.of({
			record: ({ trays, vacated }, at) =>
				Ref.update(held, (readings) => {
					const filled = trays.reduce(
						(all, report) =>
							HashMap.set(
								all,
								report.slot,
								readingAfter(HashMap.get(all, report.slot), report, at),
							),
						readings,
					)

					return vacated.reduce((all, slot) => HashMap.set(all, slot, emptyAt(at)), filled)
				}),
			latest: (slot) => Ref.get(held).pipe(Effect.map((readings) => HashMap.get(readings, slot))),
		})
	}),
)
