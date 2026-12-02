import { Array as Arr, Option, Order } from "effect"
import { deltaE76 } from "./colour-distance"

type ColourWord = { readonly name: string; readonly hex: string }

// Coarse on purpose: a swatch stays the exact colour, and a word only has to let a person recognise it.
const words: ReadonlyArray<ColourWord> = [
	{ name: "black", hex: "#1a1a1a" },
	{ name: "dark grey", hex: "#4d4d4d" },
	{ name: "grey", hex: "#808080" },
	{ name: "light grey", hex: "#b8b8b8" },
	{ name: "white", hex: "#f5f5f5" },
	{ name: "red", hex: "#d32f2f" },
	{ name: "dark red", hex: "#8b1a1a" },
	{ name: "pink", hex: "#f48fb1" },
	{ name: "orange", hex: "#f57c00" },
	{ name: "yellow", hex: "#fdd835" },
	{ name: "beige", hex: "#e0cda9" },
	{ name: "brown", hex: "#6d4c41" },
	{ name: "lime", hex: "#aeea00" },
	{ name: "green", hex: "#2e9e4f" },
	{ name: "dark green", hex: "#1b5e20" },
	{ name: "mint", hex: "#98e0c0" },
	{ name: "teal", hex: "#00897b" },
	{ name: "cyan", hex: "#26c6da" },
	{ name: "light blue", hex: "#81c8f0" },
	{ name: "blue", hex: "#1e66d0" },
	{ name: "navy", hex: "#16265e" },
	{ name: "blue-grey", hex: "#5b6579" },
	{ name: "purple", hex: "#7b3fa0" },
	{ name: "lavender", hex: "#c0a8e0" },
	{ name: "magenta", hex: "#d81b8c" },
	{ name: "gold", hex: "#c9a227" },
	{ name: "silver", hex: "#a9aeb3" },
]

const validHex = /^#[0-9a-fA-F]{6}$/u

// The nearest plain word for a colour written as #rrggbb. None for anything else.
export const colourWord = (hex: string): Option.Option<string> => {
	if (!validHex.test(hex)) return Option.none()

	const nearest = Arr.sort(
		words.map(({ name, hex: reference }) => ({ name, distance: deltaE76(hex, reference) })),
		Order.mapInput(Order.Number, ({ distance }: { readonly distance: number }) => distance),
	)

	return Option.map(Arr.head(nearest), ({ name }) => name)
}

// What the display of a filament says: its colour word, and flecks when it has a second colour.
export const filamentColourName = (
	colourHex: Option.Option<string>,
	speckleColourHex: Option.Option<string>,
): Option.Option<string> =>
	Option.flatMap(colourHex, colourWord).pipe(
		Option.map((word) => (Option.isSome(speckleColourHex) ? `${word} with flecks` : word)),
	)
