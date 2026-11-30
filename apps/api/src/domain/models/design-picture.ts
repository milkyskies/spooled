import { Schema } from "effect"
import { DesignId } from "./design"

export const PictureType = Schema.Literals(["image/jpeg", "image/png", "image/webp"])
export type PictureType = typeof PictureType.Type

export const maxPictureBytes = 2 * 1024 * 1024

export class DesignPicture extends Schema.Class<DesignPicture>("DesignPicture")({
	designId: DesignId,
	contentType: PictureType,
	bytes: Schema.Uint8Array,
}) {}
