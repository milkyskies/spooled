import { Option } from "effect"
import { DesignId } from "../../domain/models/design"
import { FilamentId } from "../../domain/models/filament"
import { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PrintJobRecord } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { QueueEntryId, QueueEntryRecord } from "../../domain/models/queue-entry"
import { Spool, SpoolId } from "../../domain/models/spool"
import { CalendarDate, Grams, Name, PositiveGrams, Slug, Yen } from "../../domain/models/values"

export const exampleId = (suffix: number) =>
	`01902d4e-7a1c-7c3f-bf2a-${suffix.toString().padStart(12, "0")}`

export const exampleSpool = (fields: Partial<Spool> = {}) =>
	new Spool({
		id: SpoolId.make(exampleId(9001)),
		filamentId: FilamentId.make(exampleId(9002)),
		shop: Name.make("Amazon"),
		purchasedOn: CalendarDate.make("2026-11-20"),
		priceYen: Yen.make(2400),
		netGrams: PositiveGrams.make(1000),
		remainingGrams: Grams.make(1000),
		status: "open",
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})

export const examplePlate = (fields: Partial<PlateRecord> = {}) =>
	new PlateRecord({
		id: PlateId.make(exampleId(9003)),
		designId: DesignId.make(exampleId(9004)),
		designSlug: Slug.make("clips"),
		name: Name.make("clips"),
		minutes: Option.none(),
		notes: Option.none(),
		outputs: [],
		filaments: [],
		slice: Option.none(),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})

export const exampleQueueEntry = (fields: Partial<QueueEntryRecord> = {}) =>
	new QueueEntryRecord({
		id: QueueEntryId.make(exampleId(9005)),
		plateId: Option.none(),
		plateName: Option.none(),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		designSlug: Option.none(),
		label: Option.none(),
		minutes: Option.none(),
		purpose: "stock",
		orderId: Option.none(),
		dueOn: Option.none(),
		priority: 0,
		status: "queued",
		printJobId: Option.none(),
		printAnyway: false,
		pinnedPlace: Option.none(),
		pinnedStartAt: Option.none(),
		pinnedVersionId: Option.none(),
		plateWashed: false,
		rightPlateOn: false,
		levelingOn: false,
		firstLayerWatched: false,
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})

export const examplePrintJob = (fields: Partial<PrintJobRecord> = {}) =>
	new PrintJobRecord({
		outsideStart: Option.none(),
		id: PrintJobId.make(exampleId(9006)),
		startedAt: new Date(0),
		finishedAt: Option.none(),
		minutes: Option.none(),
		plate: Option.none(),
		designId: Option.none(),
		designSlug: Option.none(),
		outcome: "success",
		purpose: "stock",
		failureReason: Option.none(),
		notes: Option.none(),
		source: "manual",
		printerJobId: Option.none(),
		needsReview: false,
		startedOutside: false,
		reviewNote: Option.none(),
		gramsEstimate: Option.none(),
		plateId: Option.none(),
		filaments: [],
		outputs: [],
		plateOutputs: [],
		leftNozzleId: Option.none(),
		rightNozzleId: Option.none(),
		bedId: Option.none(),
		leftNozzleKey: Option.none(),
		rightNozzleKey: Option.none(),
		bedKey: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})
