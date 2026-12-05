import { describe, expect, it } from "vitest"
import type { RunVersion } from "@/models/queue-entry"
import { olderVersionQuestion, runVersionText, shortHash } from "./run-version-wording"

const version = (number: number, newestNumber: number): RunVersion => ({
	versionId: "v",
	number,
	newestNumber,
	fingerprint: "0123456789abcdef",
	slicedAt: new Date(2026, 11, 4, 14, 2),
})

describe("run version wording", () => {
	it("names the newest version with the time it was sliced", () => {
		expect(runVersionText(version(3, 3))).toBe("v3 · sliced 4 Dec 14:02")
	})

	it("names the newer version a pinned run leaves behind", () => {
		expect(runVersionText(version(2, 3))).toBe("v2 · v3 exists")
		expect(olderVersionQuestion(version(2, 3))).toBe("Print v2? v3 exists")
	})

	it("shortens the file's hash for the hover", () => {
		expect(shortHash("0123456789abcdef")).toBe("01234567")
	})
})
