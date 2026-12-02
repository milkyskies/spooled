import { Schema } from "effect"
import { PictureType } from "./design-picture"
import { PrintJobId } from "./print-job-id"

export const PrintPhotoId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("PrintPhotoId"))
export type PrintPhotoId = typeof PrintPhotoId.Type

export const maxPrintPhotos = 10

export const PrintPhoto = Schema.Struct({
	id: PrintPhotoId,
	contentType: PictureType,
	byteCount: Schema.Int,
	createdAt: Schema.Date,
})
export type PrintPhoto = typeof PrintPhoto.Type

export class PrintPhotoBytes extends Schema.Class<PrintPhotoBytes>("PrintPhotoBytes")({
	id: PrintPhotoId,
	printJobId: PrintJobId,
	contentType: PictureType,
	bytes: Schema.Uint8Array,
}) {}

export const PrintPhotoCount = Schema.Struct({
	printJobId: PrintJobId,
	count: Schema.Int,
})
export type PrintPhotoCount = typeof PrintPhotoCount.Type
