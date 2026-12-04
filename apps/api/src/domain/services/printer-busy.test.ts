import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { PrinterState } from "../models/live-printer-status"
import { printerBusy } from "./printer-busy"

const reading = (state: PrinterState, remainingMinutes?: number) => ({
	state,
	remainingMinutes: Option.fromUndefinedOr(remainingMinutes),
	updatedAt: Option.some(new Date("2026-12-04T18:12:00+09:00")),
})

describe("printerBusy", () => {
	it("names the finish of the running print in Japan time", () => {
		expect(printerBusy(reading("printing", 45))).toStrictEqual(
			Option.some("Printer busy until 18:57"),
		)
	})

	it("says so when the printer is paused or offline", () => {
		expect(printerBusy(reading("paused", 45))).toStrictEqual(
			Option.some("Printer busy, paused on another print"),
		)
		expect(printerBusy(reading("offline"))).toStrictEqual(Option.some("Printer offline"))
	})

	it("is free when idle, finished or failed", () => {
		expect(printerBusy(reading("idle"))).toStrictEqual(Option.none())
		expect(printerBusy(reading("finished"))).toStrictEqual(Option.none())
		expect(printerBusy(reading("failed"))).toStrictEqual(Option.none())
	})
})
