import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { PlateId } from "../models/plate-id"
import { isReadyToStart } from "./check-queue-entry"

const plateId = Option.some(PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000a1"))

const ticked = {
	printAnyway: false,
	plateWashed: true,
	rightPlateOn: true,
	levelingOn: true,
}

const notReady = Option.some({ ready: false, checks: [] })

describe("ready to start", () => {
	it("needs a plate that is not ready to be marked print anyway", () => {
		expect(isReadyToStart({ ...ticked, plateId }, notReady)).toBe(false)
		expect(isReadyToStart({ ...ticked, plateId, printAnyway: true }, notReady)).toBe(true)
	})

	it("needs only the three ticks for an entry without a plate", () => {
		const entry = { ...ticked, plateId: Option.none() }

		expect(isReadyToStart(entry, Option.none())).toBe(true)
		expect(isReadyToStart({ ...entry, printAnyway: true }, Option.none())).toBe(true)

		for (const tick of ["plateWashed", "rightPlateOn", "levelingOn"] as const) {
			expect(isReadyToStart({ ...entry, printAnyway: true, [tick]: false }, Option.none())).toBe(
				false,
			)
		}
	})
})
