import { Array as Arr, Match, Option, Result } from "effect"
import type { Filament } from "../models/filament"
import type { PlateAtStart } from "../models/plate-at-start"
import { maxRunFileAttempts, type OutsideFile, type RunFile } from "../models/run-file"
import { SlotLine } from "../models/slot-line"
import type { SlotLoad } from "../models/slot-load"
import type { ListedSpool } from "../models/spool"
import { type FilamentKey, Grams, type PositiveGrams } from "../models/values"
import type { RunLink } from "./run-link"
import { isUsedTray, slotOfTray } from "./spool-of-tray"

export type SlotBooks = {
	readonly slots: ReadonlyArray<SlotLoad>
	readonly spools: ReadonlyArray<Pick<ListedSpool, "id" | "status" | "remainingGrams">>
	readonly filaments: ReadonlyMap<string, Pick<Filament, "name">>
}

export type NeededFilament = {
	readonly filamentKey: FilamentKey
	readonly grams: typeof PositiveGrams.Type
}

type Held = {
	readonly slot: SlotLoad["slot"]
	readonly leftGrams: number
}

// A spool marked empty holds nothing, whatever grams are still recorded on it.
const heldIn = (slot: SlotLoad, books: SlotBooks): Option.Option<Held> =>
	Option.flatMap(slot.spoolId, (id) =>
		Option.fromUndefinedOr(books.spools.find((spool) => spool.id === id)).pipe(
			Option.map((spool) => ({
				slot: slot.slot,
				leftGrams: spool.status === "empty" ? 0 : spool.remainingGrams,
			})),
		),
	)

const fullestFirst = (held: ReadonlyArray<Held>) =>
	held.toSorted((a, b) => b.leftGrams - a.leftGrams || a.slot.localeCompare(b.slot))

const filamentOf = (needed: NeededFilament, books: SlotBooks) => ({
	filamentKey: needed.filamentKey,
	filamentName: books.filaments.get(needed.filamentKey)?.name ?? needed.filamentKey,
	neededGrams: needed.grams,
})

const lineFor = ({ slot, leftGrams }: Held, needed: NeededFilament, books: SlotBooks): SlotLine => {
	const line = { slot, leftGrams: Grams.make(leftGrams), ...filamentOf(needed, books) }

	return leftGrams >= needed.grams
		? SlotLine.cases.Enough.make(line)
		: SlotLine.cases.Short.make(line)
}

// Grams that round to nothing are not charged, so they are not checked.
const worthChecking = ({ grams }: NeededFilament) => Math.round(grams * 100) / 100 >= 0.1

// Without a report of which slot feeds a filament, the slot holding it with the most filament stands for it, as one spool of the filament with enough does for the plate.
const lineOfFilament = (needed: NeededFilament, books: SlotBooks): SlotLine => {
	const holding = books.slots.filter((slot) =>
		Option.contains(slot.filamentKey, needed.filamentKey),
	)
	const [fullest] = fullestFirst(Arr.getSomes(holding.map((slot) => heldIn(slot, books))))

	return fullest === undefined
		? SlotLine.cases.NoSlot.make(filamentOf(needed, books))
		: lineFor(fullest, needed, books)
}

export const slotLinesOfPlate = (
	plate: ReadonlyArray<NeededFilament>,
	books: SlotBooks,
): ReadonlyArray<SlotLine> =>
	plate.filter(worthChecking).map((needed) => lineOfFilament(needed, books))

// The slots a print's trays name, in the order of the report, with the slot that holds no record of the tray left out.
const usedSlots = (trayMapping: Option.Option<ReadonlyArray<number>>, books: SlotBooks) =>
	Arr.dedupe(Option.getOrElse(trayMapping, () => []).filter(isUsedTray)).flatMap((code) =>
		Result.match(slotOfTray(code), {
			onFailure: () => [],
			onSuccess: (name) => Arr.fromNullishOr(books.slots.find(({ slot }) => slot === name)),
		}),
	)

// The trays a print used say which slots feed it, and the plate's filaments are matched to them as charging does. A filament that no single used tray holds falls back to the plate rule, unless a used slot without a spool already explains it.
const lineOfRun = (
	trusted: Extract<PlateAtStart, { readonly _tag: "Trusted" }>,
	trayMapping: Option.Option<ReadonlyArray<number>>,
	books: SlotBooks,
): ReadonlyArray<SlotLine> => {
	const used = usedSlots(trayMapping, books)
	const loaded = used.filter((slot) => Option.isSome(heldIn(slot, books)))
	const empty = used.filter((slot) => Option.isNone(heldIn(slot, books)))
	const spoolless = empty.map((slot) =>
		SlotLine.cases.NoSpool.make({ slot: slot.slot, waiting: slot.assignment === "asked" }),
	)

	const filaments = trusted.filaments
		.filter(worthChecking)
		.flatMap((needed): ReadonlyArray<SlotLine> => {
			const holding = loaded.filter((slot) => Option.contains(slot.filamentKey, needed.filamentKey))
			const [only, second] = holding
			const held = Option.flatMap(Option.fromUndefinedOr(only), (slot) => heldIn(slot, books))

			if (second === undefined && Option.isSome(held)) return [lineFor(held.value, needed, books)]

			return spoolless.length > 0 && used.length > 0 && holding.length === 0
				? []
				: [lineOfFilament(needed, books)]
		})

	return [...filaments, ...spoolless]
}

export type RunOrigin = {
	readonly startLink: Option.Option<RunLink>
	// The file the run saved while it printed, or the attempts to save it.
	readonly file: Option.Option<
		Pick<RunFile, "filaments" | "seconds" | "slicedFileId" | "plateVersionId" | "attempts">
	>
	// False when the printer gave no https link, so no file can be saved.
	readonly fetchable: boolean
}

const outsideFileOf = ({ file, fetchable }: RunOrigin): OutsideFile =>
	Option.match(file, {
		onNone: () => (fetchable ? "saving" : "no-file"),
		onSome: (saved) => {
			if (Option.isSome(saved.plateVersionId)) return "from-version"

			if (Option.isSome(saved.slicedFileId)) return "not-from-plate"

			return saved.attempts >= maxRunFileAttempts || !fetchable ? "no-file" : "saving"
		},
	})

// A print started outside spooled under a name no plate has is not a plate to check, so it says what its file uses instead of warning.
const outsideLine = (origin: RunOrigin): SlotLine =>
	SlotLine.cases.Outside.make({
		filaments: Option.match(origin.file, {
			onNone: () => [],
			onSome: ({ filaments }) => filaments,
		}),
		minutes: Option.flatMap(origin.file, ({ seconds }) => seconds).pipe(
			Option.map((seconds) => Math.round(seconds / 60)),
		),
		file: outsideFileOf(origin),
	})

export const slotLinesOfRun = (
	plate: PlateAtStart,
	trayMapping: Option.Option<ReadonlyArray<number>>,
	books: SlotBooks,
	origin: RunOrigin,
): ReadonlyArray<SlotLine> =>
	Match.value(plate).pipe(
		Match.tag("Trusted", (trusted) => lineOfRun(trusted, trayMapping, books)),
		Match.tag("Distrusted", ({ reason, unknownPlate }) =>
			unknownPlate === true && Option.isNone(origin.startLink)
				? [outsideLine(origin)]
				: [SlotLine.cases.Unknown.make({ reason })],
		),
		Match.exhaustive,
	)

const grams = (value: number) => `${Math.round(value * 10) / 10} g`

// The warning for a line, or nothing for a line that warns of nothing.
export const describeSlotLine = (line: SlotLine): Option.Option<string> =>
	SlotLine.match(line, {
		Enough: () => Option.none(),
		Short: ({ slot, filamentName, leftGrams, neededGrams }) =>
			Option.some(
				`${slot}, ${filamentName}: ${grams(leftGrams)} left, ${grams(neededGrams)} needed`,
			),
		NoSpool: ({ slot, waiting }) =>
			Option.some(
				waiting
					? `${slot} waits for someone to say which spool it holds`
					: `${slot} holds no spool spooled knows`,
			),
		NoSlot: ({ filamentName, neededGrams }) =>
			Option.some(`${filamentName}: no slot holds it, ${grams(neededGrams)} needed`),
		Unknown: ({ reason }) => Option.some(reason),
		Outside: () => Option.none(),
	})
