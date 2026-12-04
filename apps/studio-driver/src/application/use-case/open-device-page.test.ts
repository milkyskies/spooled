import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { fakeStudioLayer, mainWindowId, makeFakeStudio } from "../../test-support/fake-studio"
import { openDevicePage } from "./open-device-page"

describe("opening the Device page", () => {
	it.live(
		"sets a main window narrower than 1900 px to the display's size before it reads the page",
		() =>
			Effect.gen(function* () {
				const studio = makeFakeStudio({
					linux: true,
					mainBounds: Option.some({ width: 1198, height: 773 }),
				})
				const page = yield* openDevicePage.pipe(Effect.provide(fakeStudioLayer(studio)))

				expect(studio.fits).toEqual([mainWindowId])
				expect(page.window.bounds.width).toBe(1918)
			}),
	)

	it.live("leaves a main window at the display's size as it is", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({
				linux: true,
				mainBounds: Option.some({ width: 1918, height: 1050 }),
			})

			yield* openDevicePage.pipe(Effect.provide(fakeStudioLayer(studio)))

			expect(studio.fits).toEqual([])
		}),
	)

	it.live("names the session unit on ceres, not the Mac, when Studio is missing on Linux", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ linux: true, running: false })
			const failure = yield* openDevicePage.pipe(
				Effect.flip,
				Effect.provide(fakeStudioLayer(studio)),
			)

			expect(failure._tag).toBe("StudioMissing")
			expect(failure.message).toBe("Bambu Studio is not running")
			expect("fix" in failure ? failure.fix : "").toContain(
				"systemctl --user restart spooled-studio-session",
			)
			expect("fix" in failure ? failure.fix : "").not.toContain("Mac")
		}),
	)
})
