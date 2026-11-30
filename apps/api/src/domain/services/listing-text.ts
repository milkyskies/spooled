import { Option } from "effect"
import type { DesignSizeValue } from "../models/design-size"

const placeholder = /\{([^{}\n]+)\}/gu

const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" })

const graphemes = (text: string): ReadonlyArray<string> =>
	Array.from(segmenter.segment(text), ({ segment }) => segment)

// A shop's form counts what a person sees as one character, so a full-width letter or an emoji is one.
export const countCharacters = (text: string): number => graphemes(text).length

export const firstCharacters = (text: string, count: number): string =>
	graphemes(text).slice(0, count).join("")

// A key that names no size stays as it is written.
export const fillSizes = (text: string, sizes: ReadonlyArray<DesignSizeValue>): string =>
	text.replace(placeholder, (written, key: string) =>
		Option.match(Option.fromNullishOr(sizes.find((size) => size.key === key)), {
			onNone: () => written,
			onSome: (size) => String(size.value),
		}),
	)

export const unknownSizeKeys = (
	text: string,
	sizes: ReadonlyArray<DesignSizeValue>,
): ReadonlyArray<string> => [
	...new Set(
		Array.from(text.matchAll(placeholder), ([, key = ""]) => key).filter(
			(key) => !sizes.some((size) => size.key === key),
		),
	),
]
