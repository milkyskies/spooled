import { describe, expect, it } from "@effect/vitest"
import { deviceControlsShot } from "../../test-support/fake-studio"
import { lampIconRegion, regionIsLit } from "./lamp-light"

const label = (text: string) => {
	const found = deviceControlsShot.lines.find((line) => line.text === text)

	if (found === undefined) throw new Error(`fixture has no ${text}`)

	return found
}

describe("the lamp's bulb", () => {
	it("reads as lit when Studio draws it green", () => {
		expect(regionIsLit(deviceControlsShot.png, lampIconRegion(label("Lamp")))).toBe(true)
	})

	it("does not read a grey icon as lit", () => {
		expect(regionIsLit(deviceControlsShot.png, lampIconRegion(label("100%")))).toBe(false)
	})
})
