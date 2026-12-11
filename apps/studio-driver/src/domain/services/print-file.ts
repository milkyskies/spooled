import { Context, type Effect } from "effect"
import type { BadRequest, DialogOpen, FileUnavailable, NotConfirmed } from "../models/failure"
import type { DriverError } from "./cua-driver"

export type DownloadedPrint = {
	readonly path: string
	// The plates that carry sliced G-code, from the file's Metadata/plate_<n>.gcode entries.
	readonly slicedPlates: ReadonlyArray<number>
}

export class PrintFiles extends Context.Service<
	PrintFiles,
	{
		// Saves the sliced file at url, a link spooled signs so it carries no key, to a local path Studio can open.
		readonly download: (url: string) => Effect.Effect<DownloadedPrint, FileUnavailable>
		// Hands the file to the Studio that is already running, which loads it in place of the open project. BadRequest means Studio could not read the file.
		readonly openInStudio: (
			path: string,
		) => Effect.Effect<void, NotConfirmed | DialogOpen | BadRequest | DriverError>
		// Whether the Studio program that openInStudio runs is where the settings say.
		readonly studioInstalled: Effect.Effect<boolean>
	}
>()("PrintFiles") {}

const plateEntry = /^Metadata\/plate_(\d+)\.gcode$/u

export const slicedPlates = (entryNames: ReadonlyArray<string>) =>
	entryNames
		.flatMap((name) => {
			const number = plateEntry.exec(name)?.[1]

			return number === undefined ? [] : [Number(number)]
		})
		.toSorted((a, b) => a - b)
