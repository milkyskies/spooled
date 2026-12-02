import { describe, expect, it } from "vitest"
import { confirmText, decodeSpoolFile, exportFileName, importCountsText } from "./spool-file"

const bytesOf = (values: ReadonlyArray<number>) => new Uint8Array(values).buffer

describe("decodeSpoolFile", () => {
	it("reads UTF-8", () => {
		expect(decodeSpoolFile(new TextEncoder().encode("翡翠").buffer)).toBe("翡翠")
	})

	it("falls back to Shift-JIS when the bytes are not UTF-8", () => {
		// 翡翠 in Shift-JIS.
		expect(decodeSpoolFile(bytesOf([0x94, 0xf3, 0x8d, 0xe0]))).toBe("翡翠")
	})
})

describe("wording", () => {
	it("names the file by day", () => {
		expect(exportFileName(new Date(2026, 11, 2))).toBe("spooled-spools-2026-12-02.csv")
	})

	it("counts rows", () => {
		expect(importCountsText(3, 1, 1)).toBe("3 ready, 1 skipped, 1 error")
	})

	it("says what an import changes in the books", () => {
		expect(confirmText(2)).toContain("They count toward the cash total")
		expect(confirmText(1)).toContain("It counts")
	})
})
