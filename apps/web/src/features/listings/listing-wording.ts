import type { Listing, ListingImageKind, ListingStatus, ListingTextField } from "@/models/listing"

export const statusLabels: Record<ListingStatus, string> = {
	draft: "Draft",
	live: "Live",
	paused: "Paused",
	ended: "Ended",
}

export const kindLabels: Record<ListingImageKind, string> = {
	render: "Render",
	photo: "Photo",
	drawing: "Drawing",
	card: "Card",
}

export const fieldLabels: Record<ListingTextField, string> = {
	title: "Title",
	description: "Description",
	tags: "Tags",
	category: "Category",
	material: "Material",
	colour: "Colour",
	dispatchNote: "Dispatch note",
}

export const imagesWording = (listing: Listing) =>
	listing.counts.images === 0
		? "No images yet"
		: `${listing.counts.imagesMade} of ${listing.counts.images} images made`

export const outOfDateWording = (listing: Listing) =>
	listing.outOfDateFields.map((field) => fieldLabels[field].toLowerCase()).join(", ")

export const blockingCount = (listing: Listing) =>
	listing.findings.filter((finding) => finding.blocksLive).length

export const countWording = (
	count: number,
	limit: number | undefined,
	one: string,
	many: string,
) => {
	if (limit === undefined) return `${count} ${count === 1 ? one : many}`

	return `${count} of ${limit} ${limit === 1 ? one : many}`
}
