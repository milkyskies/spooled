import type { Listing, ListingImage } from "@/models/listing"

const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const

const fileWords = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/gu, "")

// The position comes first, so the saved files sort in the order the shop's form takes them.
export const imageFileName = (listing: Listing, image: ListingImage) => {
	const position = listing.images.findIndex((entry) => entry.id === image.id) + 1
	const words = [position.toString().padStart(2, "0"), listing.productSku, fileWords(image.job)]
	const extension = image.file ? extensions[image.file.contentType] : "jpg"

	return `${words.filter((word) => word !== "").join("-")}.${extension}`
}

export const moved = <Item>(items: ReadonlyArray<Item>, from: number, to: number) => {
	const item = items[from]

	if (item === undefined || to < 0 || to >= items.length) return items

	return items.toSpliced(from, 1).toSpliced(to, 0, item)
}

export const canShare = (file: File) =>
	typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true

export const downloadFile = (file: File) => {
	const url = URL.createObjectURL(file)
	const link = document.createElement("a")

	link.href = url
	link.download = file.name
	link.click()

	// Safari reads the address after the click returns.
	setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
