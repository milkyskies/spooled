import { Context, Data, type Effect, type Option } from "effect"
import type { PermissionMissing } from "../models/failure"
import type { StudioWindow } from "../models/studio-window"
import type { Region, TextLine } from "./screen-text"

export class DriverError extends Data.TaggedError("DriverError")<{ readonly reason: string }> {}

// What a call into macOS can fail with: cua-driver or a script broke, or macOS refused a privacy permission the owner has to grant.
export type DriverFault = DriverError | PermissionMissing

export type Screenshot = {
	readonly png: Uint8Array
	readonly width: number
	readonly height: number
}

// The accessibility and window tools of cua-driver that the Studio driver uses. None of them activates Studio or moves the real cursor.
export class CuaDriver extends Context.Service<
	CuaDriver,
	{
		// Fails with PermissionMissing when cua-driver cannot read or drive other apps, which otherwise shows up only as empty windows.
		readonly checkAccess: Effect.Effect<void, DriverFault>
		readonly findRunningApp: (bundleId: string) => Effect.Effect<Option.Option<number>, DriverError>
		readonly listWindows: (pid: number) => Effect.Effect<ReadonlyArray<StudioWindow>, DriverError>
		readonly windowTree: (pid: number, windowId: number) => Effect.Effect<string, DriverError>
		readonly screenshot: (windowId: number) => Effect.Effect<Screenshot, DriverError>
		readonly pressElement: (
			pid: number,
			windowId: number,
			elementIndex: number,
		) => Effect.Effect<void, DriverError>
		// x and y are pixels of the window's full-resolution screenshot.
		readonly clickAt: (
			pid: number,
			windowId: number,
			x: number,
			y: number,
		) => Effect.Effect<void, DriverError>
		// Posts one key, such as "escape", to the app's event queue. The app does not need to be in front. With a window id, the Linux helper activates that window first; the Mac sends the key to its key window.
		readonly pressKey: (
			pid: number,
			key: string,
			windowId?: number,
		) => Effect.Effect<void, DriverError>
		// Posts a key combination, modifiers first, such as ["cmd", "a"], to the focused element, or on Linux to the window named.
		readonly hotkey: (
			pid: number,
			keys: ReadonlyArray<string>,
			windowId?: number,
		) => Effect.Effect<void, DriverError>
		// Types the text into the element that has the focus.
		readonly typeText: (pid: number, text: string) => Effect.Effect<void, DriverError>
	}
>()("CuaDriver") {}

export class TextReader extends Context.Service<
	TextReader,
	{
		readonly read: (png: Uint8Array) => Effect.Effect<ReadonlyArray<TextLine>, DriverError>
		// Reads one region of the screenshot enlarged by scale. The lines' boxes are in the whole screenshot's pixels.
		readonly readRegion: (
			png: Uint8Array,
			region: Region,
			scale: number,
		) => Effect.Effect<ReadonlyArray<TextLine>, DriverError>
	}
>()("TextReader") {}
