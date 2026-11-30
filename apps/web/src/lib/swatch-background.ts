// Three grids of different sizes keep the flecks from lining up.
const fleckGrids = [
	{ at: "30% 25%", size: "13px 11px" },
	{ at: "70% 65%", size: "19px 17px" },
	{ at: "45% 80%", size: "11px 23px" },
]

export const swatchBackground = (
	colourHex: string | undefined,
	speckleColourHex: string | undefined,
) => {
	const base = colourHex ?? "var(--muted)"

	if (!speckleColourHex) return base

	const flecks = fleckGrids.map(
		(grid) =>
			`radial-gradient(circle at ${grid.at}, ${speckleColourHex} 0 1px, transparent 1.5px) 0 0 / ${grid.size}`,
	)

	return [...flecks, base].join(", ")
}
