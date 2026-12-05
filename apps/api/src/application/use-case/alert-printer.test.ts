import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { TestClock } from "effect/testing"
import { HeldValue } from "../../domain/models/held-value"
import { blankReading } from "../../domain/models/live-printer-status"
import { PrinterJobId } from "../../domain/models/print-job"
import type { RunningPrint } from "../../domain/models/running-print"
import { Name } from "../../domain/models/values"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { unknownSetup } from "../../domain/services/current-setup"
import { IdGenerator } from "../../domain/services/id-generator"
import { printerErrorTextsOf } from "../../domain/services/printer-error-texts"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { ProblemReading } from "../../domain/services/printer-problem"
import { checkPrinterSilence } from "./check-printer-silence"
import { type AlertStore, makeAlertStore, makeAlertsLive } from "./in-memory-alerts"
import { notePrinterProblem } from "./note-printer-problem"

const unused = () => Effect.die("not used")

const onThePrinter: RunningPrint = {
	run: {
		firstSeenAt: new Date(0),
		startSeen: true,
		printerJobId: PrinterJobId.make("job-1"),
		firstSeenPreparing: false,
		printerJobSettled: true,
		plateName: Option.some(Name.make("cable-clips")),
		taskId: HeldValue.Unknown(),
		jobId: HeldValue.Unknown(),
		subtaskId: HeldValue.Unknown(),
		startTime: HeldValue.Unknown(),
		shownBefore: Option.none(),
		seenRunning: true,
		pastFirstLayer: true,
		progress: Option.some(40),
		lastLayer: Option.none(),
		layerCount: Option.none(),
		trayMapping: Option.none(),
		earlierFailReason: Option.none(),
		cancelled: false,
		fileUrl: Option.none(),
		firstLayerAnnounced: true,
		plate: Option.none(),
		plateProvable: true,
		startLink: Option.none(),
	},
	setup: unknownSetup,
	startSlots: [],
	queueStarted: true,
	ended: Option.none(),
	attempts: 0,
	nextAttemptAt: Option.none(),
	lastError: Option.none(),
	updatedAt: new Date(0),
}

const testLive = (
	store: AlertStore,
	prints: ReadonlyArray<RunningPrint> = [],
	texts: Readonly<Record<string, string>> = {},
) => {
	let nextId = 0

	return Layer.mergeAll(
		makeAlertsLive(store),
		PrinterMonitorLive,
		printerErrorTextsOf(texts),
		Layer.succeed(RunningPrintRepository, {
			findAll: () => Effect.succeed(prints),
			insert: unused,
			update: unused,
			saveFirstLayer: unused,
			saveEnd: unused,
			markQueueStarted: unused,
			recordFailure: unused,
			remove: unused,
		}),
		Layer.succeed(IdGenerator, {
			nextId: () =>
				Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-${String(++nextId).padStart(12, "0")}`),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
	)
}

const subjects = (store: AlertStore) => [...store.alerts.values()].map(({ subject }) => subject)

const heardNow = (millis: number) =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor

		yield* monitor.publish(
			blankReading({
				connected: true,
				state: "printing",
				updatedAt: Option.some(new Date(millis)),
			}),
		)
	})

const check = checkPrinterSilence({ listeningSince: new Date(0) })

describe("printer lost during a print", () => {
	it.effect("is announced after 5 minutes without a report, once for the print", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* TestClock.adjust("10 minutes")
			yield* heardNow(600_000)
			yield* TestClock.adjust("299 seconds")
			yield* check

			expect(subjects(store)).toEqual([])

			yield* TestClock.adjust("1 second")
			yield* check
			yield* check
			// Heard again, and then lost again during the same print.
			yield* heardNow(900_000)
			yield* check
			yield* TestClock.adjust("20 minutes")
			yield* check

			expect(subjects(store)).toMatchObject([
				{ _tag: "PrinterLost", plate: Option.some("cable-clips") },
			])
		}).pipe(Effect.provide(testLive(store, [onThePrinter])))
	})

	it.effect("counts from the start of the server when nothing was heard since", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* TestClock.adjust("4 minutes")
			yield* check

			expect(subjects(store)).toEqual([])

			yield* TestClock.adjust("1 minute")
			yield* check

			expect(subjects(store)).toHaveLength(1)
		}).pipe(Effect.provide(testLive(store, [onThePrinter])))
	})

	it.effect("says nothing when no print is running", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* TestClock.adjust("1 hour")
			yield* check

			expect(subjects(store)).toEqual([])
		}).pipe(Effect.provide(testLive(store)))
	})
})

const jammed = (stopped: boolean, code = 0x03008004) =>
	ProblemReading.Listed({ code, stopped, plate: Option.some("cable-clips") })

describe("printer stopped on a problem", () => {
	it.effect("is announced once until the printer stops listing the error", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* notePrinterProblem(jammed(true))
			yield* notePrinterProblem(jammed(false))
			yield* notePrinterProblem(jammed(true))
			yield* notePrinterProblem(ProblemReading.Unknown())
			yield* notePrinterProblem(jammed(true))

			expect(subjects(store)).toHaveLength(1)

			yield* notePrinterProblem(ProblemReading.Clear())
			yield* notePrinterProblem(jammed(true))

			expect(subjects(store)).toHaveLength(2)
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("is not announced while the printer carries on", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* notePrinterProblem(jammed(false))

			expect(subjects(store)).toEqual([])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("announces a different error", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* notePrinterProblem(jammed(true))
			yield* notePrinterProblem(jammed(true, 0x07008001))

			expect(subjects(store)).toMatchObject([{ code: 0x03008004 }, { code: 0x07008001 }])
		}).pipe(Effect.provide(testLive(store)))
	})

	it.effect("carries Bambu's sentence for the code", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* notePrinterProblem(jammed(true, 0x05008099))

			expect(subjects(store)).toMatchObject([
				{ code: 0x05008099, text: Option.some("AI detected potential print shift or collapse.") },
			])
		}).pipe(
			Effect.provide(
				testLive(store, [], { "05008099": "AI detected potential print shift or collapse." }),
			),
		)
	})

	it.effect("carries no sentence for a code the table lacks", () => {
		const store = makeAlertStore()

		return Effect.gen(function* () {
			yield* notePrinterProblem(jammed(true))

			expect(subjects(store)).toMatchObject([{ text: Option.none() }])
		}).pipe(Effect.provide(testLive(store)))
	})
})
