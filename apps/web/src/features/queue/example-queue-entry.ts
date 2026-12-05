import { QueueEntry } from "@/models/queue-entry"

type QueueEntryFields = ConstructorParameters<typeof QueueEntry>[0]

// For tests.
export const exampleQueueEntry = (
	fields: Partial<QueueEntryFields> & Pick<QueueEntryFields, "id">,
) =>
	new QueueEntry({
		plateId: undefined,
		plateName: fields.id,
		designSlug: undefined,
		label: undefined,
		minutes: 60,
		minutesUnknown: false,
		purpose: "stock",
		orderId: undefined,
		dueOn: undefined,
		priority: 0,
		status: "queued",
		notes: undefined,
		estimatedStartAt: new Date(0),
		estimatedFinishAt: new Date(0),
		fromLastReport: false,
		late: false,
		orderNumber: undefined,
		pin: undefined,
		pinnedVersionId: undefined,
		version: undefined,
		modelChanged: false,
		readiness: undefined,
		printAnyway: false,
		plateWashed: false,
		rightPlateOn: false,
		levelingOn: false,
		firstLayerWatched: false,
		readyToStart: false,
		slotLines: [],
		...fields,
	})
