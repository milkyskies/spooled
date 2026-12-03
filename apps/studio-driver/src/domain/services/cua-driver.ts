import { Context, Data, type Effect, type Option } from "effect"
import type { StudioWindow } from "../models/studio-window"
import type { TextLine } from "./screen-text"

export class DriverError extends Data.TaggedError("DriverError")<{ readonly reason: string }> {}

export type Screenshot = {
	readonly png: Uint8Array
	readonly width: number
	readonly height: number
}

// The accessibility and window tools of cua-driver that the Studio driver uses. None of them activates Studio or moves the real cursor.
export class CuaDriver extends Context.Service<
	CuaDriver,
	{
		readonly findRunningApp: (bundleId: string) => Effect.Effect<Option.Option<number>, DriverError>
		readonly listWindows: (pid: number) => Effect.Effect<ReadonlyArray<StudioWindow>, DriverError>
		readonly windowTree: (pid: number, windowId: number) => Effect.Effect<string, DriverError>
		readonly screenshot: (windowId: number) => Effect.Effect<Screenshot, DriverError>
		readonly pressElement: (
			pid: number,
			windowId: number,
			elementIndex: number,
		) => Effect.Effect<void, DriverError>
		// x and y are in cua-driver's click space, the screenshot scaled to maxImageDimension.
		readonly clickAt: (
			pid: number,
			windowId: number,
			x: number,
			y: number,
		) => Effect.Effect<void, DriverError>
		readonly maxImageDimension: Effect.Effect<number, DriverError>
		// Posts one key, such as "escape", to the app's event queue. The app does not need to be in front.
		readonly pressKey: (pid: number, key: string) => Effect.Effect<void, DriverError>
	}
>()("CuaDriver") {}

export class TextReader extends Context.Service<
	TextReader,
	{ readonly read: (png: Uint8Array) => Effect.Effect<ReadonlyArray<TextLine>, DriverError> }
>()("TextReader") {}
