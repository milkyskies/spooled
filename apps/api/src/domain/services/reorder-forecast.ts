import { Array as Arr, DateTime, Option, Order } from "effect"
import type { Filament } from "../models/filament"
import type { PrintJobFilament, PrintJobRecord } from "../models/print-job"
import {
	ReorderForecast,
	ReorderRow,
	type ReorderSettings,
	type ReorderState,
} from "../models/reorder"
import type { ListedSpool } from "../models/spool"
import { CalendarDate, Grams, type FilamentKey as Key } from "../models/values"
import { japanDate } from "./japan-date"

export const windowDays = 90

const dayMs = 24 * 60 * 60 * 1000

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / dayMs

const addDays = (date: string, days: number) =>
	CalendarDate.make(
		DateTime.formatIsoDateUtc(DateTime.makeUnsafe(Date.parse(`${date}T00:00:00Z`) + days * dayMs)),
	)

const roundGrams = (grams: number) => Math.round(grams * 10) / 10

type Use = { readonly day: string; readonly grams: number }

// Days with use count from the first one, so a filament bought last week is not diluted by days before it existed.
const rateOf = (uses: ReadonlyArray<Use>, today: string): number | undefined => {
	const days = new Set(uses.map(({ day }) => day))

	if (days.size < 2) return undefined

	const first = Math.min(...Array.from(days, dayNumber))
	const span = dayNumber(today) - first + 1

	return uses.reduce((sum, { grams }) => sum + grams, 0) / span
}

const stateOf = (
	stock: number,
	rate: number | undefined,
	settings: ReorderSettings,
	queueShort: number,
): ReorderState => {
	if (rate === undefined) return queueShort > 0 ? "low" : "noForecast"

	const daysLeft = stock / rate

	if (daysLeft <= settings.deliveryDays) return "outSoon"

	if (stock <= rate * (settings.deliveryDays + settings.marginDays) || queueShort > 0) return "low"

	return "ok"
}

const urgency: Record<ReorderState, number> = { outSoon: 0, low: 1, noForecast: 2, ok: 3 }

export const reorderForecast = ({
	filaments,
	spools,
	jobs,
	queueNeed,
	settings,
	now,
}: {
	readonly filaments: ReadonlyArray<Pick<Filament, "key" | "name">>
	readonly spools: ReadonlyArray<Pick<ListedSpool, "filamentKey" | "status" | "remainingGrams">>
	// Print jobs of the last ninety days.
	readonly jobs: ReadonlyArray<
		Pick<PrintJobRecord, "startedAt"> & {
			readonly filaments: ReadonlyArray<Pick<PrintJobFilament, "filamentKey" | "grams">>
		}
	>
	readonly queueNeed: ReadonlyMap<Key, number>
	readonly settings: ReorderSettings
	readonly now: Date
}): ReorderForecast => {
	const today = japanDate(now)
	const unwatched = new Set<string>(settings.unwatched)
	const stock = new Map<Key, number>()

	for (const spool of spools) {
		if (spool.status === "empty") continue

		stock.set(spool.filamentKey, (stock.get(spool.filamentKey) ?? 0) + spool.remainingGrams)
	}

	const uses = new Map<Key, Array<Use>>()

	for (const job of jobs) {
		const day = japanDate(job.startedAt)

		for (const { filamentKey, grams } of job.filaments) {
			uses.set(filamentKey, [...(uses.get(filamentKey) ?? []), { day, grams }])
		}
	}

	const rows = filaments
		.filter(({ key }) => !unwatched.has(key))
		.flatMap((filament) => {
			const onShelf = stock.get(filament.key) ?? 0
			const need = queueNeed.get(filament.key) ?? 0
			const used = uses.get(filament.key) ?? []

			if (!(onShelf > 0 && used.length > 0) && need <= onShelf) return []

			const rate = rateOf(used, today)
			const short = Math.max(0, need - onShelf)
			const point =
				rate === undefined ? undefined : rate * (settings.deliveryDays + settings.marginDays)

			return [
				new ReorderRow({
					filamentKey: filament.key,
					filamentName: filament.name,
					stockGrams: Grams.make(roundGrams(onShelf)),
					gramsPerDay: rate === undefined ? Option.none() : Option.some(roundGrams(rate)),
					daysLeft: rate === undefined ? Option.none() : Option.some(Math.floor(onShelf / rate)),
					reorderBy:
						rate === undefined || point === undefined
							? Option.none()
							: Option.some(addDays(today, Math.max(0, Math.floor((onShelf - point) / rate)))),
					queueNeedGrams: Grams.make(roundGrams(need)),
					queueShortGrams: Grams.make(roundGrams(short)),
					state: stateOf(onShelf, rate, settings, short),
				}),
			]
		})

	return new ReorderForecast({
		settings,
		rows: Arr.sort(
			rows,
			Order.mapInput(Order.Number, ({ state }: ReorderRow) => urgency[state]),
		),
		unwatched: filaments
			.filter(({ key }) => unwatched.has(key))
			.map(({ key, name }) => ({ filamentKey: key, filamentName: name })),
	})
}
