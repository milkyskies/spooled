import { describe, expect, it } from "vitest"
import { decodeSpoolFile } from "./spool-file"

const bytesOf = (values: ReadonlyArray<number>) => new Uint8Array(values).buffer

describe("decodeSpoolFile", () => {
	it("reads UTF-8", () => {
		expect(decodeSpoolFile(new TextEncoder().encode("翡翠").buffer)).toBe("翡翠")
	})

	it("falls back to Shift-JIS when the bytes are not UTF-8", () => {
		// 日本語 in Shift-JIS.
		expect(decodeSpoolFile(bytesOf([0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea]))).toBe("日本語")
	})
})
