import { Duration, Effect, Option } from "effect"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { clickPoint, type TextLine } from "../../domain/services/screen-text"

// Polls until found returns a value or the wait runs out.
export const waitFor = <A, E, R>(
	found: Effect.Effect<Option.Option<A>, E, R>,
	wait: Duration.Duration,
) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const attempts = Math.max(
			1,
			Math.ceil(Duration.toMillis(wait) / Math.max(1, Duration.toMillis(timing.pollEvery))),
		)

		for (let attempt = 0; attempt < attempts; attempt++) {
			const value = yield* found

			if (Option.isSome(value)) return value

			yield* Effect.sleep(timing.pollEvery)
		}

		return yield* found
	})

export const listWindows = (pid: number) => CuaDriver.use((driver) => driver.listWindows(pid))

export const findWindow = (pid: number, title: string) =>
	listWindows(pid).pipe(
		Effect.map((windows) =>
			Option.fromNullishOr(windows.find((window) => window.is_on_screen && window.title === title)),
		),
	)

export const waitGone = (pid: number, window: StudioWindow) =>
	DriverTiming.use((timing) =>
		waitFor(
			listWindows(pid).pipe(
				Effect.map((windows) =>
					windows.some((each) => each.window_id === window.window_id && each.is_on_screen)
						? Option.none()
						: Option.some(true),
				),
			),
			timing.dialogWait,
		),
	)

export const readWindow = (window: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const reader = yield* TextReader
		const screenshot = yield* driver.screenshot(window.window_id)

		return { screenshot, lines: yield* reader.read(screenshot.png) }
	})

export const clickLine = (pid: number, window: StudioWindow, line: TextLine) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const point = clickPoint(line)

		yield* driver.clickAt(pid, window.window_id, point.x, point.y)
	})
