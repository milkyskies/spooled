import { Context, type Effect, type Option } from "effect"
import type { DriverError } from "./cua-driver"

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

// The parts of Studio that cua-driver cannot reach: closed menus, the ticks of checkboxes, and the system file panel. Pressing them must not bring Studio to the front either.
export class AppControls extends Context.Service<
	AppControls,
	{
		// path is the menu bar title followed by each item, such as ["File", "Import", "Import Configs..."].
		readonly pressMenuItem: (
			pid: number,
			path: ReadonlyArray<string>,
		) => Effect.Effect<void, DriverError>
		readonly hasMenuItem: (
			pid: number,
			path: ReadonlyArray<string>,
		) => Effect.Effect<boolean, DriverError>
		// Every checkbox of the window in the order the window lists them.
		readonly checkboxes: (
			pid: number,
			windowTitle: string,
		) => Effect.Effect<ReadonlyArray<Checkbox>, DriverError>
		// position counts from 0 in the order checkboxes returns.
		readonly toggleCheckbox: (
			pid: number,
			windowTitle: string,
			position: number,
		) => Effect.Effect<void, DriverError>
		readonly closeWindow: (pid: number, windowTitle: string) => Effect.Effect<void, DriverError>
		// None when Studio shows no file panel.
		readonly openPanel: (pid: number) => Effect.Effect<Option.Option<OpenPanel>, DriverError>
		// Selects the file in the panel's current folder and presses Open. False when the folder does not list it.
		readonly chooseFile: (pid: number, fileName: string) => Effect.Effect<boolean, DriverError>
		readonly cancelOpenPanel: (pid: number) => Effect.Effect<void, DriverError>
	}
>()("AppControls") {}
