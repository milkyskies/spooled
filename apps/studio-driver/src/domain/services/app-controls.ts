import { Context, type Effect, type Option } from "effect"
import type { DriverFault } from "./cua-driver"

export type Checkbox = {
	// The text drawn beside the checkbox, empty when there is none.
	readonly label: string
	readonly ticked: boolean
}

export type OpenPanel = {
	// The name of the folder the panel shows, not its path.
	readonly folder: string
	readonly files: ReadonlyArray<string>
}

// A rectangle in points, measured from the top left corner of the window's frame, title bar included.
export type Frame = {
	readonly x: number
	readonly y: number
	readonly width: number
	readonly height: number
}

// A window found by its exact title, whether or not the window list shows it. Linux only.
export type NamedWindow = {
	readonly window_id: number
	readonly title: string
	// xwininfo reports it IsViewable. Studio keeps an unmapped Send print job window between prints.
	readonly mapped: boolean
	// The window manager marks it _NET_WM_STATE_HIDDEN.
	readonly hidden: boolean
	// It is in _NET_CLIENT_LIST, which the window list reads. On 2026-12-05 the Send dialog was not.
	readonly listed: boolean
	readonly bounds: { readonly width: number; readonly height: number }
}

// The parts of Studio that cua-driver cannot reach: closed menus, the ticks of checkboxes, where buttons sit, and the system file panel. Pressing them must not bring Studio to the front either.
export class AppControls extends Context.Service<
	AppControls,
	{
		// path is the menu bar title followed by each item, such as ["File", "Import", "Import Configs..."].
		readonly pressMenuItem: (
			pid: number,
			path: ReadonlyArray<string>,
		) => Effect.Effect<void, DriverFault>
		// True when every path shows. On Linux they are all looked for in one opening of the menu.
		readonly hasMenuItems: (
			pid: number,
			paths: ReadonlyArray<ReadonlyArray<string>>,
		) => Effect.Effect<boolean, DriverFault>
		// Every checkbox of the window in the order the window lists them.
		readonly checkboxes: (
			pid: number,
			windowTitle: string,
		) => Effect.Effect<ReadonlyArray<Checkbox>, DriverFault>
		// position counts from 0 in the order checkboxes returns.
		readonly toggleCheckbox: (
			pid: number,
			windowTitle: string,
			position: number,
		) => Effect.Effect<void, DriverFault>
		// Every button of the window whose description is the label, in the order the window lists them. cua-driver's tree has no frames.
		readonly buttonFrames: (
			pid: number,
			windowTitle: string,
			label: string,
		) => Effect.Effect<ReadonlyArray<Frame>, DriverFault>
		readonly closeWindow: (pid: number, windowTitle: string) => Effect.Effect<void, DriverFault>
		// Sets the main window to the display's size, so Studio's Device page shows every AMS slot and Load and Unload. A no-op on the Mac.
		readonly fitWindow: (pid: number, windowId: number) => Effect.Effect<void, DriverFault>
		// None when Studio shows no file panel.
		readonly openPanel: (pid: number) => Effect.Effect<Option.Option<OpenPanel>, DriverFault>
		// On the Mac, selects the file by its name in the panel's current folder and presses Open, false when the folder does not list it. On Linux, types the file's absolute path into GTK's chooser and presses Open, false when the chooser shows no Open.
		readonly chooseFile: (pid: number, fileName: string) => Effect.Effect<boolean, DriverFault>
		readonly cancelOpenPanel: (pid: number) => Effect.Effect<void, DriverFault>
		// Every window titled exactly title. Linux only: the Mac fails, so a wrong backend gate shows.
		readonly namedWindows: (
			pid: number,
			title: string,
		) => Effect.Effect<ReadonlyArray<NamedWindow>, DriverFault>
		// Activates the window and rests the pointer inside it, which makes Studio paint a dialog it left black. Clicks nothing. Linux only.
		readonly revealWindow: (pid: number, windowId: number) => Effect.Effect<void, DriverFault>
		// Clicks the window manager's close box of the window's title bar. Linux only.
		readonly closeBox: (pid: number, windowId: number) => Effect.Effect<void, DriverFault>
	}
>()("AppControls") {}
