import { PNG } from "pngjs"
import type { Region } from "../domain/services/screen-text"

// A copy of the PNG with one rectangle filled, such as Load drawn enabled in Studio's green.
export const paint = (
	png: Uint8Array,
	region: Region,
	colour: readonly [number, number, number],
): Uint8Array => {
	const image = PNG.sync.read(Buffer.from(png))

	for (let y = region.y; y < region.y + region.height; y++)
		for (let x = region.x; x < region.x + region.width; x++) {
			const offset = (y * image.width + x) * 4

			image.data[offset] = colour[0]
			image.data[offset + 1] = colour[1]
			image.data[offset + 2] = colour[2]
		}

	return new Uint8Array(PNG.sync.write(image))
}
