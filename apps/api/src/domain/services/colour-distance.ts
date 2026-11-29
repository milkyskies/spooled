// The sRGB transfer curve, taking a channel from 0 to 255 to linear light from 0 to 1.
const linear = (channel: number) => {
	const value = channel / 255

	return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

const labCurve = (ratio: number) =>
	ratio > (6 / 29) ** 3 ? Math.cbrt(ratio) : ratio / (3 * (6 / 29) ** 2) + 4 / 29

// CIELAB under the D65 white point of a colour written as #rrggbb.
const toLab = (hex: string) => {
	const channel = (start: number) => linear(Number.parseInt(hex.slice(start, start + 2), 16))
	const red = channel(1)
	const green = channel(3)
	const blue = channel(5)
	const x = labCurve((0.4124564 * red + 0.3575761 * green + 0.1804375 * blue) / 0.95047)
	const y = labCurve(0.2126729 * red + 0.7151522 * green + 0.072175 * blue)
	const z = labCurve((0.0193339 * red + 0.119192 * green + 0.9503041 * blue) / 1.08883)

	return { lightness: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) }
}

// The CIE76 difference between two colours written as #rrggbb. About 2 is barely visible, and black to white is 100.
export const deltaE76 = (first: string, second: string): number => {
	const one = toLab(first)
	const other = toLab(second)

	return Math.hypot(one.lightness - other.lightness, one.a - other.a, one.b - other.b)
}
