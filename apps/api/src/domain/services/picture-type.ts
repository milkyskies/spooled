import { Option } from "effect"
import type { PictureType } from "../models/design-picture"

const jpegStart = [0xff, 0xd8, 0xff]
const pngStart = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const riff = [0x52, 0x49, 0x46, 0x46]
const webp = [0x57, 0x45, 0x42, 0x50]

// A WebP file holds its own length between the two words.
const webpWordAt = 8

const hasAt = (bytes: Uint8Array, offset: number, expected: ReadonlyArray<number>): boolean =>
	expected.every((byte, index) => bytes[offset + index] === byte)

// What a file claims to be is worth nothing, so only its own first bytes decide.
export const pictureType = (bytes: Uint8Array): Option.Option<PictureType> => {
	if (hasAt(bytes, 0, jpegStart)) return Option.some("image/jpeg")
	if (hasAt(bytes, 0, pngStart)) return Option.some("image/png")
	if (hasAt(bytes, 0, riff) && hasAt(bytes, webpWordAt, webp)) return Option.some("image/webp")

	return Option.none()
}
