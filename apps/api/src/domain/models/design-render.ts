import { Schema } from "effect"
import { DesignId } from "./design"
import { PictureType } from "./design-picture"
import { NonBlankText } from "./values"

export const DesignRenderId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("DesignRenderId"),
)
export type DesignRenderId = typeof DesignRenderId.Type

export const DesignRenderCaption = NonBlankText.check(Schema.isMaxLength(200))

export const maxRenderBytes = 5 * 1024 * 1024

// A design holds any number of renders, oldest first.
export class DesignRender extends Schema.Class<DesignRender>("DesignRender")({
	id: DesignRenderId,
	caption: Schema.OptionFromNullOr(DesignRenderCaption),
	contentType: PictureType,
	byteCount: Schema.Int,
	createdAt: Schema.Date,
}) {}

export class DesignRenderFile extends Schema.Class<DesignRenderFile>("DesignRenderFile")({
	id: DesignRenderId,
	designId: DesignId,
	caption: Schema.OptionFromNullOr(DesignRenderCaption),
	contentType: PictureType,
	bytes: Schema.Uint8Array,
}) {}
