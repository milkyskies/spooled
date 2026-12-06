import { basename, isAbsolute, relative, resolve } from "node:path"
import { Context, type Effect, Option } from "effect"
import { labelKey } from "./screen-text"

// A project the driver handed to Studio, as Studio names it and as the file sits on disk.
export type OpenedProject = {
	readonly project: string
	readonly path: string
	readonly openedAt: string
}

export class OpenedProjects extends Context.Service<
	OpenedProjects,
	{
		// Puts the project first. The one it replaces stays as the second record, because while the new file opens Studio's main window still shows the old project, and that is the one the prompt is about. Two records at most.
		readonly record: (opened: OpenedProject) => Effect.Effect<void>
		// The newest record.
		readonly current: Effect.Effect<Option.Option<OpenedProject>>
		// Every record, the newest first. A missing or unreadable file reads as none.
		readonly all: Effect.Effect<ReadonlyArray<OpenedProject>>
		readonly clear: Effect.Effect<void>
		// Keeps the records whose project is the one the main window shows, and deletes the rest.
		readonly syncTitle: (mainTitle: string) => Effect.Effect<void>
	}
>()("OpenedProjects") {}

// Studio names the project after the file without .3mf, and a sliced file's name also ends in .gcode.
export const projectName = (path: string) =>
	basename(path)
		.replace(/\.3mf$/iu, "")
		.replace(/\.gcode$/iu, "")

// A modified project shows a leading * in the main window's title.
export const titleProject = (mainTitle: string) => labelKey(mainTitle).replace(/^\*/u, "")

export const showsRecordedProject = (mainTitle: string, opened: OpenedProject) =>
	titleProject(mainTitle) === labelKey(opened.project)

const isUnder = (path: string, folder: string) => {
	const inside = relative(resolve(folder), resolve(path))

	return inside !== "" && !inside.startsWith("..") && !isAbsolute(inside)
}

// True only for an exact match of the title without its *, and a recorded file under the folder the driver downloads to. A project the owner opened, or one the driver never recorded, is the owner's.
export const isDriverProject = (
	mainTitle: string,
	opened: Option.Option<OpenedProject>,
	printsPath: string,
) =>
	Option.isSome(opened) &&
	showsRecordedProject(mainTitle, opened.value) &&
	isUnder(opened.value.path, printsPath)
