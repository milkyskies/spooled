import { Data } from "effect"
import type { ListingDetail } from "@/services/api/_generated/spooled"

export type ListingStatus = ListingDetail["status"]
export type ListingImageKind = ListingDetail["images"][number]["kind"]
export type ListingTextField = ListingDetail["outOfDateFields"][number]
export type ListingFinding = ListingDetail["findings"][number]
export type ListingSize = ListingDetail["sizes"][number]

type ImageDto = ListingDetail["images"][number]

export class ListingImage extends Data.Class<{
	readonly id: string
	readonly job: string
	readonly kind: ListingImageKind
	readonly note: string | undefined
	readonly file: NonNullable<ImageDto["file"]> | undefined
}> {
	static fromApi(dto: ImageDto): ListingImage {
		return new ListingImage({
			id: dto.id,
			job: dto.job,
			kind: dto.kind,
			note: dto.note ?? undefined,
			file: dto.file ?? undefined,
		})
	}
}

export class Listing extends Data.Class<{
	readonly id: string
	readonly designSlug: string
	readonly productId: string
	readonly productSku: string
	readonly productName: string
	readonly productVariant: string | undefined
	readonly shopName: string
	readonly status: ListingStatus
	readonly priceYen: number
	readonly url: string | undefined
	readonly title: string | undefined
	readonly description: string | undefined
	readonly tags: ReadonlyArray<string>
	readonly category: string | undefined
	readonly material: string | undefined
	readonly colour: string | undefined
	readonly dispatchNote: string | undefined
	readonly filled: { readonly title: string | undefined; readonly description: string | undefined }
	readonly images: ReadonlyArray<ListingImage>
	readonly counts: ListingDetail["counts"]
	readonly rules: ListingDetail["rules"]
	readonly sizes: ReadonlyArray<ListingSize>
	readonly findings: ReadonlyArray<ListingFinding>
	readonly outOfDateFields: ReadonlyArray<ListingTextField>
	readonly updatedAt: Date
}> {
	static fromApi(dto: ListingDetail): Listing {
		return new Listing({
			id: dto.id,
			designSlug: dto.designSlug,
			productId: dto.productId,
			productSku: dto.productSku,
			productName: dto.productName,
			productVariant: dto.productVariant ?? undefined,
			shopName: dto.platformName,
			status: dto.status,
			priceYen: dto.priceYen,
			url: dto.url ?? undefined,
			title: dto.title ?? undefined,
			description: dto.description ?? undefined,
			tags: dto.tags,
			category: dto.category ?? undefined,
			material: dto.material ?? undefined,
			colour: dto.colour ?? undefined,
			dispatchNote: dto.dispatchNote ?? undefined,
			filled: {
				title: dto.filled.title ?? undefined,
				description: dto.filled.description ?? undefined,
			},
			images: dto.images.map(ListingImage.fromApi),
			counts: dto.counts,
			rules: dto.rules,
			sizes: dto.sizes,
			findings: dto.findings,
			outOfDateFields: dto.outOfDateFields,
			updatedAt: new Date(dto.updatedAt),
		})
	}

	get isEmpty(): boolean {
		const texts = [
			this.title,
			this.description,
			this.category,
			this.material,
			this.colour,
			this.dispatchNote,
		]

		return (
			this.images.length === 0 &&
			this.tags.length === 0 &&
			texts.every((text) => text === undefined)
		)
	}
}
