import { Effect, Option, Schema } from "effect"
import { DueDateSetByOrder } from "../../domain/models/due-date-set-by-order"
import { OrderId } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import type { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { PlateNotReady } from "../../domain/models/plate-not-ready"
import { PlateVersionId } from "../../domain/models/plate-version"
import { PlateVersionHasNoFile } from "../../domain/models/plate-version-has-no-file"
import { PlateVersionNotFound } from "../../domain/models/plate-version-not-found"
import { PrintMinutes, PrintPurpose } from "../../domain/models/print-job"
import {
	type CheckedQueueEntry,
	QueueEntryId,
	QueuePriority,
} from "../../domain/models/queue-entry"
import { CalendarDate } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { checkEntry } from "../../domain/services/check-queue-entry"
import { IdGenerator } from "../../domain/services/id-generator"
import { plateReadiness, type ReadinessBooks } from "../../domain/services/plate-readiness"
import { findQueueEntry } from "./find-queue-entry"
import { readReadinessBooks } from "./read-readiness-books"
import type { ReadinessServices } from "./readiness-services"

export const PLATE_REQUIRED_MESSAGE =
	"A queue entry needs a plate. Add the design and its plate first with CreateDesign and CreatePlate, then queue the plate by its plateId from ListPlates."

export const AddQueueEntryInput = Schema.Struct({
	plateId: PlateId.annotate({
		description:
			"The id of the plate to print, from ListPlates. Required: every run prints a recorded plate.",
	}).pipe(Schema.annotateKey({ messageMissingKey: PLATE_REQUIRED_MESSAGE })),
	minutes: Schema.OptionFromOptionalNullOr(
		PrintMinutes.annotate({
			description: "How long the run takes, in minutes. Defaults to the plate's.",
		}),
	),
	purpose: PrintPurpose,
	orderId: Schema.OptionFromOptionalNullOr(
		OrderId.annotate({
			description: "The order the run is for, from ListOrders. The entry is due on its ship date.",
		}),
	),
	dueOn: Schema.OptionFromOptionalNullOr(
		CalendarDate.annotate({
			description: "The day it is needed. Leave it out for an entry with an orderId.",
		}),
	),
	priority: Schema.OptionFromOptionalNullOr(
		QueuePriority.annotate({
			description: "Higher prints first among entries due the same day. Defaults to 0.",
		}),
	),
	printAnyway: Schema.OptionFromOptionalNullOr(
		Schema.Boolean.annotate({
			description:
				"Add the run although its plate is not ready to print. Never pass it unless the owner said to print anyway. Defaults to false.",
		}),
	),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
	versionId: Schema.OptionFromOptionalNullOr(
		PlateVersionId.annotate({
			description:
				"Print this version of the plate again, by its id from ListPlateVersions. The run is pinned to it and sends that version's newest kept file, even after a newer version begins. Omit it to follow the newest version. This is the only way to reprint a stored file.",
		}),
	),
})
export type AddQueueEntryInput = typeof AddQueueEntryInput.Type

const findPlate = (id: PlateId) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const found = yield* plates.findById(id)

		if (Option.isNone(found)) {
			return yield* new PlateNotFound({ id })
		}

		return found.value
	})

const requireOrder = (id: OrderId) =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const found = yield* orders.findById(id)

		if (Option.isNone(found)) {
			return yield* new OrderNotFound({ id })
		}
	})

// A test run is checked without the tested check.
const checkPlate = (
	plate: PlateRecord,
	input: AddQueueEntryInput,
	books: ReadinessBooks,
	printAnyway: boolean,
) =>
	Effect.gen(function* () {
		const readiness = plateReadiness(plate, books, Option.some(input.purpose))

		if (!readiness.ready && !printAnyway) {
			return yield* new PlateNotReady({
				id: plate.id,
				name: plate.name,
				checks: readiness.checks.filter((check) => check.state !== "pass"),
			})
		}

		return readiness
	})

// A run pinned to a version prints that version's newest kept file, so a version with no file cannot be pinned.
const requirePrintableVersion = (versionId: PlateVersionId, plateId: PlateId) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository
		const version = yield* versions.findById(versionId)

		if (Option.isNone(version) || version.value.plateId !== plateId) {
			return yield* new PlateVersionNotFound({ id: versionId })
		}

		if (version.value.slices.length === 0) {
			return yield* new PlateVersionHasNoFile({ id: versionId, number: version.value.number })
		}
	})

// Runs inside one transaction under the queue lock, so the plate cannot be changed between its check and the insert.
const storeEntry = (input: AddQueueEntryInput) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository
		const ids = yield* IdGenerator

		yield* queue.lock()

		if (Option.isSome(input.orderId)) {
			if (Option.isSome(input.dueOn)) {
				return yield* new DueDateSetByOrder({ orderId: input.orderId.value })
			}

			yield* requireOrder(input.orderId.value)
		}

		const plate = yield* findPlate(input.plateId)

		if (Option.isSome(input.versionId)) {
			yield* requirePrintableVersion(input.versionId.value, input.plateId)
		}

		const printAnyway = Option.getOrElse(input.printAnyway, () => false)
		const books = yield* readReadinessBooks
		const readiness = yield* checkPlate(plate, input, books, printAnyway)
		const id = QueueEntryId.make(yield* ids.nextId())

		yield* queue.insert([
			{
				id,
				plateId: input.plateId,
				minutes: Option.orElse(input.minutes, () => plate.minutes),
				purpose: input.purpose,
				orderId: input.orderId,
				dueOn: input.dueOn,
				priority: Option.getOrElse(input.priority, () => 0),
				status: "queued",
				printAnyway,
				notes: input.notes,
				pinnedVersionId: input.versionId,
			},
		])

		const stored = yield* findQueueEntry(id).pipe(
			Effect.catchTag("QueueEntryNotFound", (cause) => Effect.fail(new DbError({ cause }))),
		)

		return checkEntry(stored, Option.some(readiness))
	})

export const addQueueEntry = (
	input: AddQueueEntryInput,
): Effect.Effect<
	CheckedQueueEntry,
	| DbError
	| PlateNotFound
	| PlateNotReady
	| OrderNotFound
	| DueDateSetByOrder
	| PlateVersionNotFound
	| PlateVersionHasNoFile,
	| PlateRepository
	| PlateVersionRepository
	| OrderRepository
	| QueueRepository
	| ReadinessServices
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storeEntry(input))
	}).pipe(Effect.withSpan("addQueueEntry"))
