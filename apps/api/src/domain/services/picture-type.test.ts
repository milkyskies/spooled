import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { pictureType } from "./picture-type"

const text = (value: string) => new TextEncoder().encode(value)
const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

describe("pictureType", () => {
	it("recognises the three supported types by their first bytes", () => {
		expect(pictureType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toEqual(
			Option.some("image/jpeg"),
		)
		expect(pictureType(Uint8Array.from(png))).toEqual(Option.some("image/png"))
		expect(pictureType(text("RIFF\0\0\0\0WEBPVP8 "))).toEqual(Option.some("image/webp"))
	})

	it("refuses a sound file, which also starts with RIFF", () => {
		expect(pictureType(text("RIFF\0\0\0\0WAVEfmt "))).toEqual(Option.none())
	})

	it("refuses a file that ends inside the signature", () => {
		expect(pictureType(Uint8Array.from(png.slice(0, 7)))).toEqual(Option.none())
		expect(pictureType(new Uint8Array())).toEqual(Option.none())
	})

	it("refuses SVG and GIF", () => {
		expect(pictureType(text("<svg xmlns="))).toEqual(Option.none())
		expect(pictureType(text("GIF89a"))).toEqual(Option.none())
	})
})
