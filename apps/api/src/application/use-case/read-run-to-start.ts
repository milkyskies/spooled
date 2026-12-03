import { Array as Arr, Effect, Option } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import type { QueueEntryId } from "../../domain/models/queue-entry"
import { SlotLine } from "../../domain/models/slot-line"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { checkEntries } from "../../domain/services/check-queue-entry"
import type { ExpectedFilament, RunToStart } from "../../domain/services/print-start-checks"
import { slicedPlateNumbers } from "../../domain/services/sliced-file-fingerprint"
import { findQueueEntry } from "./find-queue-entry"
import { readReadinessBooks } from "./read-readiness-books"

// The plate's latest stored copy. A file that holds several plates starts its first one.
const readFile = (plateId: Option.Option<PlateId>) =>
	Effect.gen(function* () {
		const files = yield* SlicedFileRepository

		if (Option.isNone(plateId)) return Option.none()

		const [latest] = yield* files.findForPlate(plateId.value)

		if (latest === undefined) return Option.none()

		const file = yield* files.find(latest.id)

		return Option.flatMap(file, ({ id, bytes }) =>
			Option.map(Arr.head(slicedPlateNumbers(bytes)), (plate) => ({ id, plate })),
		)
	})

export const readRunToStart = (id: QueueEntryId) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const entry = yield* findQueueEntry(id)
		const plate = yield* Option.match(entry.plateId, {
			onNone: () => Effect.succeedNone,
			onSome: (plateId) => plates.findById(plateId),
		})
		const books = yield* readReadinessBooks
		const [checked] = checkEntries([entry], Option.toArray(plate), books)
		const slotLines = checked?.slotLines ?? []

		const expected = slotLines.flatMap((line): ReadonlyArray<ExpectedFilament> => {
			if (!SlotLine.guards.Enough(line) && !SlotLine.guards.Short(line)) return []

			const filament = books.filaments.get(line.filamentKey)

			if (filament === undefined) return []

			return [
				{
					name: line.filamentName,
					material: filament.material,
					colourHex: filament.colourHex,
					slot: line.slot,
				},
			]
		})

		return {
			queueEntryId: entry.id,
			status: entry.status,
			plateName: entry.plateName,
			printAnyway: entry.printAnyway,
			slotLines,
			expected,
			file: yield* readFile(entry.plateId),
		} satisfies RunToStart
	}).pipe(Effect.withSpan("readRunToStart", { attributes: { "queue_entry.id": id } }))
