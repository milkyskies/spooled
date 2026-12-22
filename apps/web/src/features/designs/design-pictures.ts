import { extensionOf } from "@/features/shared/picture-file"
import { listingPictures, type ViewerPicture } from "@/features/shared/viewer-picture"
import type { Listing } from "@/models/listing"
import {
	type DesignRenderEncoded,
	designsGetDesignRenderFile,
} from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"

export const renderPictures = (
	slug: string,
	renders: ReadonlyArray<DesignRenderEncoded>,
): ReadonlyArray<ViewerPicture> =>
	renders.map((render, position) => ({
		key: render.id,
		label: render.caption ?? "Render",
		tag: `Render #${position + 1}`,
		fileName: `${slug}-render-${position + 1}.${extensionOf(render.contentType)}`,
		contentType: render.contentType,
		file: {
			queryKey: designKeys.render(slug, render.id),
			load: () => designsGetDesignRenderFile(slug, render.id),
		},
	}))

// The renders come first, then each listing's images in the listing's own order.
export const designPictures = (
	slug: string,
	renders: ReadonlyArray<DesignRenderEncoded>,
	listings: ReadonlyArray<Listing>,
): ReadonlyArray<ViewerPicture> => [
	...renderPictures(slug, renders),
	...listings
		.filter((listing) => listing.designSlug === slug)
		.flatMap((listing) => listingPictures(listing)),
]
