import { describe, expect, it } from "vitest"
import { countCharacters, fillSizes, tagsOf } from "@/features/listings/listing-text"

const sizes = [{ key: "widthCm", value: 12.5, unit: "cm", updatedAt: "2026-11-30T00:00:00Z" }]

describe("countCharacters", () => {
	it("counts full width, emoji and combined marks as one each", () => {
		expect(countCharacters("シュリンプホテル｜エビの隠れ家")).toBe(15)
		expect(countCharacters("👨‍👩‍👧‍👦がa")).toBe(3)
	})
})

describe("fillSizes", () => {
	it("fills a known key and leaves an unknown one as written", () => {
		expect(fillSizes("幅{widthCm}×高さ{heightCm}cm", sizes)).toBe("幅12.5×高さ{heightCm}cm")
	})
})

describe("tagsOf", () => {
	it("reads one tag per line or comma, without blanks and repeats", () => {
		expect(tagsOf(" エビ\n\n水槽、アクアリウム,エビ ")).toEqual(["エビ", "水槽", "アクアリウム"])
	})
})
