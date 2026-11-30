import { describe, expect, it } from "@effect/vitest"
import { type DesignSizeValue, SizeKey } from "../models/design-size"
import { countCharacters, fillSizes, firstCharacters, unknownSizeKeys } from "./listing-text"

const size = (key: string, value: number): DesignSizeValue => ({
	key: SizeKey.make(key),
	value,
	unit: "cm",
})

const sizes = [size("widthCm", 12.5), size("depthCm", 8)]

describe("countCharacters", () => {
	it("counts what a shop's form counts", () => {
		expect(countCharacters("シュリンプホテル｜エビの隠れ家")).toBe(15)
		expect(countCharacters("abc１２３ 。")).toBe(8)
		expect(countCharacters("👨‍👩‍👧‍👦🦐")).toBe(2)
		expect(countCharacters("が")).toBe(1)
		expect(countCharacters("一\n二")).toBe(3)
		expect(countCharacters("")).toBe(0)
	})

	it("cuts a title where the shop does", () => {
		expect(firstCharacters("シュリンプホテル｜エビの隠れ家 積み石シェルター", 15)).toBe(
			"シュリンプホテル｜エビの隠れ家",
		)
	})
})

describe("fillSizes", () => {
	it("writes each known size in place of its key and leaves the rest as written", () => {
		expect(fillSizes("約幅{widthCm}×奥行{depthCm}×高さ{heightCm}cm", sizes)).toBe(
			"約幅12.5×奥行8×高さ{heightCm}cm",
		)
		expect(fillSizes("{ widthCm } {} {\nwidthCm}", sizes)).toBe("{ widthCm } {} {\nwidthCm}")
	})
})

describe("unknownSizeKeys", () => {
	it("names each unknown key once", () => {
		expect(unknownSizeKeys("{widthCm} {a} {a} {幅}", sizes)).toEqual(["a", "幅"])
	})
})
