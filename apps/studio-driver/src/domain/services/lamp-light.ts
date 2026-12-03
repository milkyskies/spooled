import { PNG } from "pngjs"
import type { TextLine } from "./screen-text"

export type Region = {
	readonly x: number
	readonly y: number
	readonly width: number
	readonly height: number
}

// Studio's Lamp button says nothing about the light to accessibility. Its bulb icon, drawn just above the word Lamp, turns green while the light is on.
export const lampIconRegion = (label: TextLine): Region => ({
	x: label.x,
	y: Math.max(0, Math.round(label.y - label.height * 2.2)),
	width: label.width,
	height: Math.round(label.height * 2.2) - 2,
})

const isGreen = (red: number, green: number, blue: number) =>
	green > 120 && green > red + 50 && green > blue + 50

const litShare = 0.05

export const regionIsLit = (png: Uint8Array, region: Region) => {
	const image = PNG.sync.read(Buffer.from(png))
	const right = Math.min(image.width, region.x + region.width)
	const bottom = Math.min(image.height, region.y + region.height)
	let green = 0
	let total = 0

	for (let y = Math.max(0, region.y); y < bottom; y++) {
		for (let x = Math.max(0, region.x); x < right; x++) {
			const offset = (y * image.width + x) * 4

			total++

			if (
				isGreen(image.data[offset] ?? 0, image.data[offset + 1] ?? 0, image.data[offset + 2] ?? 0)
			)
				green++
		}
	}

	return total > 0 && green / total > litShare
}
