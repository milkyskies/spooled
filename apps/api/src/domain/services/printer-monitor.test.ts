import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { blankReading, type PrinterState } from "../models/live-printer-status"
import { PrinterMonitor, PrinterMonitorLive } from "./printer-monitor"

const readingIn = (state: PrinterState) =>
	blankReading({ connected: true, state, updatedAt: Option.some(new Date(0)) })

const lastPrintAfter = (states: ReadonlyArray<PrinterState>) =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor

		yield* Effect.forEach(states, (state) => monitor.publish(readingIn(state)), { discard: true })

		return Option.map(yield* monitor.lastPrint, ({ state }) => state)
	}).pipe(Effect.provide(PrinterMonitorLive))

describe("the printer monitor's last print", () => {
	it.effect("keeps the last print while the printer is offline", () =>
		Effect.gen(function* () {
			expect(yield* lastPrintAfter(["printing", "offline"])).toStrictEqual(Option.some("printing"))
			expect(yield* lastPrintAfter(["paused", "offline", "offline"])).toStrictEqual(
				Option.some("paused"),
			)
		}),
	)

	it.effect("forgets the print once the printer reports it ended or rests", () =>
		Effect.gen(function* () {
			expect(yield* lastPrintAfter(["printing", "finished"])).toStrictEqual(Option.none())
			expect(yield* lastPrintAfter(["printing", "offline", "idle"])).toStrictEqual(Option.none())
			expect(yield* lastPrintAfter([])).toStrictEqual(Option.none())
		}),
	)
})
