import { Array as Arr, Effect, Option } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import type { PlateVersionId } from "../../domain/models/plate-version"
import type { QueueEntryId, RunVersion } from "../../domain/models/queue-entry"
import { SlotLine } from "../../domain/models/slot-line"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { checkEntries } from "../../domain/services/check-queue-entry"
import type { ExpectedFilament, RunToStart } from "../../domain/services/print-start-checks"
import { modelChangedSinceSlice, runVersion } from "../../domain/services/run-version"
import { slicedPlateNumbers } from "../../domain/services/sliced-file-fingerprint"
import { findQueueEntry } from "./find-queue-entry"
import { readReadinessBooks } from "./read-readiness-books"

// The version the run prints: the newest of its plate, or the older one it is pinned to.
const readVersion = (plateId: Option.Option<PlateId>, pinned: Option.Option<PlateVersionId>) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository

		if (Option.isNone(plateId)) return Option.none()

		return runVersion(yield* versions.findByPlate(plateId.value), pinned)
	})

// The newest file of the version. A file that holds several plates starts its first one.
const readFile = (version: Option.Option<RunVersion>) =>
	Effect.gen(function* () {
		const files = yield* SlicedFileRepository

		if (Option.isNone(version)) return Option.none()

		const file = yield* files.find(version.value.fileId)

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
		const version = yield* readVersion(entry.plateId, entry.pinnedVersionId)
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
			file: yield* readFile(version),
			modelChanged: modelChangedSinceSlice(
				Option.flatMap(plate, (found) => found.slice),
				version,
			),
		} satisfies RunToStart
	}).pipe(Effect.withSpan("readRunToStart", { attributes: { "queue_entry.id": id } }))
