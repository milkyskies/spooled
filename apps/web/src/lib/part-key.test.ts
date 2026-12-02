import { describe, expect, it } from "vitest"
import { partKey } from "./part-key"

const allowed = /^[a-z0-9]+(-[a-z0-9]+)*$/u

describe("partKey", () => {
	it("makes a key the API accepts from any name", () => {
		const names = ["0.4 Hardened (left)", "Émaillée plate!", "テクスチャ", `${"a".repeat(89)} bcd`]
		const keys = names.map((name) => partKey(name, "build-plate", []))

		expect(keys.slice(0, 3)).toEqual(["0-4-hardened-left", "emaillee-plate", "build-plate"])
		expect(keys.every((key) => allowed.test(key) && key.length <= 100)).toBe(true)
	})

	it("numbers a key that another part has", () => {
		expect(partKey("Smooth", "build-plate", ["smooth", "smooth-2"])).toBe("smooth-3")
	})
})
