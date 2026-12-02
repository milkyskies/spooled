import { Context, type Effect, type Option } from "effect"
import type { PrintJobId } from "../models/print-job-id"
import type {
	PrintPhoto,
	PrintPhotoBytes,
	PrintPhotoCount,
	PrintPhotoId,
} from "../models/print-photo"
import type { DbError } from "./db-error"

export class PrintPhotoRepository extends Context.Service<
	PrintPhotoRepository,
	{
		// Oldest first, so the newest photo comes last.
		readonly list: (printJobId: PrintJobId) => Effect.Effect<ReadonlyArray<PrintPhoto>, DbError>
		readonly find: (
			printJobId: PrintJobId,
			photoId: PrintPhotoId,
		) => Effect.Effect<Option.Option<PrintPhotoBytes>, DbError>
		// Held until the transaction ends, so two phones adding at once count one after the other.
		readonly lock: (printJobId: PrintJobId) => Effect.Effect<void, DbError>
		readonly count: (printJobId: PrintJobId) => Effect.Effect<number, DbError>
		readonly add: (photo: PrintPhotoBytes) => Effect.Effect<PrintPhoto, DbError>
		// False means the print had no such photo.
		readonly remove: (
			printJobId: PrintJobId,
			photoId: PrintPhotoId,
		) => Effect.Effect<boolean, DbError>
		// Only prints with at least one photo appear.
		readonly counts: () => Effect.Effect<ReadonlyArray<PrintPhotoCount>, DbError>
	}
>()("PrintPhotoRepository") {}
