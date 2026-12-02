import { Option } from "effect"
import type { Filament } from "../models/filament"
import type { SlotName } from "../models/printer-slot"
import type { ListedSpool } from "../models/spool"
import { filamentColourName } from "./colour-name"

const maxWords = 10

// Full-width letters become half-width, case is dropped, and katakana becomes hiragana.
const normalise = (text: string) =>
	text
		.normalize("NFKC")
		.toLowerCase()
		.replace(/[ァ-ヶ]/gu, (kana) => String.fromCodePoint((kana.codePointAt(0) ?? 0) - 0x60))

export const searchWords = (query: string): ReadonlyArray<string> =>
	normalise(query).split(/\s+/u).filter(Boolean).slice(0, maxWords)

// The slot is findable by its name and by "slot 2" for a name that ends in -2.
const slotText = (slot: SlotName) => `${slot} slot ${slot.slice(slot.lastIndexOf("-") + 1)}`

// Every word has to be found in at least one of the spool's texts, so "elegoo petg" needs both.
export const spoolMatches = (
	words: ReadonlyArray<string>,
	spool: ListedSpool,
	filament: Filament | undefined,
	slots: ReadonlyArray<SlotName>,
): boolean => {
	if (words.length === 0) return true

	const texts = [
		spool.filamentKey,
		spool.shop,
		Option.getOrElse(spool.notes, () => ""),
		filament?.name ?? "",
		filament?.brand ?? "",
		filament?.material ?? "",
		filament
			? Option.getOrElse(
					filamentColourName(filament.colourHex, filament.speckleColourHex),
					() => "",
				)
			: "",
		...slots.map(slotText),
	].map(normalise)

	return words.every((word) => texts.some((text) => text.includes(word)))
}
