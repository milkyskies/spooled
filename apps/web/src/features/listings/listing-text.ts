import type { ListingSize } from "@/models/listing"

const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" })

// Counts as the API does, so the number under a text being written is the number it is checked by.
export const countCharacters = (text: string) => Array.from(segmenter.segment(text)).length

export const fillSizes = (text: string, sizes: ReadonlyArray<ListingSize>) =>
	text.replace(/\{([^{}\n]+)\}/gu, (written, key: string) => {
		const size = sizes.find((entry) => entry.key === key)

		return size ? size.value.toString() : written
	})

export const tagsOf = (text: string): ReadonlyArray<string> => [
	...new Set(
		text
			.split(/[\n,、，]/u)
			.map((tag) => tag.trim())
			.filter((tag) => tag !== ""),
	),
]
