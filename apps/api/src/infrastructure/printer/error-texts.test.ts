import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Fiber, Option } from "effect"
import { TestClock } from "effect/testing"
import { bambuErrorTexts, modelCodeOf, parseTexts, textsUrl } from "./error-texts"

const body = JSON.stringify({
	result: 0,
	data: {
		device_hms: { en: [{ ecode: "0300010000020001", intro: "The nozzle is clogged." }] },
		device_error: {
			en: [
				{ ecode: "05008099", intro: " AI detected potential print shift or collapse. " },
				{ ecode: "05008100", intro: "" },
			],
		},
	},
})

describe("parseTexts", () => {
	it("keys both tables by their hex code and drops empty sentences", () => {
		expect(Option.map(parseTexts(body), (texts) => [...texts])).toEqual(
			Option.some([
				["05008099", "AI detected potential print shift or collapse."],
				["0300010000020001", "The nozzle is clogged."],
			]),
		)
	})

	it("is none for anything else", () => {
		expect(parseTexts("{}")).toEqual(Option.none())
		expect(parseTexts("not json")).toEqual(Option.none())
	})
})

describe("textsUrl", () => {
	it("adds the model code when the printer is known", () => {
		expect(textsUrl(Option.some("03W"))).toBe("https://e.bambulab.com/query.php?lang=en&d=03W")
		expect(textsUrl(Option.none())).toBe("https://e.bambulab.com/query.php?lang=en")
	})
})

describe("bambuErrorTexts", () => {
	it.effect("downloads once and answers from memory", () =>
		Effect.gen(function* () {
			let downloads = 0
			const texts = yield* bambuErrorTexts({
				url: "x",
				download: () =>
					Effect.sync(() => {
						downloads += 1

						return body
					}),
			})

			expect(yield* texts.find("05008099")).toEqual(
				Option.some("AI detected potential print shift or collapse."),
			)
			expect(yield* texts.find("0300010000020001")).toEqual(Option.some("The nozzle is clogged."))
			expect(yield* texts.find("99999999")).toEqual(Option.none())
			expect(downloads).toBe(1)
		}),
	)

	it.effect("shows no sentence when Bambu cannot be reached", () =>
		Effect.gen(function* () {
			const texts = yield* bambuErrorTexts({ url: "x", download: () => Effect.fail("offline") })

			expect(yield* texts.find("05008099")).toEqual(Option.none())
		}),
	)
})

describe("modelCodeOf", () => {
	it("keeps three characters of the serial and never more", () => {
		expect(modelCodeOf("03W00X123456789")).toEqual(Option.some("03W"))
		expect(textsUrl(modelCodeOf("03W00X123456789"))).not.toContain("123456789")
		expect(modelCodeOf("  ")).toEqual(Option.none())
	})
})

describe("bambuErrorTexts without waiting", () => {
	it.effect("shows the code alone when Bambu is slow, and peek never waits", () =>
		Effect.gen(function* () {
			const texts = yield* bambuErrorTexts({
				url: "x",
				download: () => Effect.never,
				waitFor: Duration.seconds(1),
			})

			expect(yield* texts.peek("05008099")).toEqual(Option.none())

			const asked = yield* Effect.forkChild(texts.find("05008099"))

			yield* TestClock.adjust("1 second")

			expect(yield* Fiber.join(asked)).toEqual(Option.none())
		}),
	)

	it.effect("downloads once for many callers at the same time", () =>
		Effect.gen(function* () {
			let downloads = 0
			const texts = yield* bambuErrorTexts({
				url: "x",
				download: () =>
					Effect.sync(() => {
						downloads += 1

						return body
					}),
			})

			yield* Effect.all([texts.find("05008099"), texts.find("05008099"), texts.peek("05008099")], {
				concurrency: "unbounded",
			})

			expect(downloads).toBe(1)
		}),
	)

	it.effect("does not try again for every report after a failure", () =>
		Effect.gen(function* () {
			let downloads = 0
			const texts = yield* bambuErrorTexts({
				url: "x",
				download: () =>
					Effect.sync(() => {
						downloads += 1
					}).pipe(Effect.andThen(Effect.fail("offline"))),
			})

			yield* texts.find("05008099")
			yield* texts.find("05008099")
			yield* texts.find("05008099")

			expect(downloads).toBe(1)
		}),
	)
})
