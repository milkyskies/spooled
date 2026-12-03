import { Data, Duration, Effect, Option } from "effect"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { clickPoint, type TextLine } from "../../domain/services/screen-text"

export class CommandFailed extends Data.TaggedError("CommandFailed")<{ readonly reason: string }> {}

export const fail = (reason: string) => Effect.fail(new CommandFailed({ reason }))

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

export const readWindow = (window: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const reader = yield* TextReader
		const screenshot = yield* driver.screenshot(window.window_id)

		return { screenshot, lines: yield* reader.read(screenshot.png) }
	})

export const clickLine = (
	pid: number,
	window: StudioWindow,
	line: TextLine,
	image: Parameters<typeof clickPoint>[1],
) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const point = clickPoint(line, image, yield* driver.maxImageDimension)

		yield* driver.clickAt(pid, window.window_id, point.x, point.y)
	})
