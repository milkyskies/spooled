import { dirname, join } from "node:path"
import { Effect, FileSystem, Layer, Option, Schema } from "effect"
import {
	type OpenedProject,
	OpenedProjects,
	showsRecordedProject,
} from "../domain/services/opened-project"
import { StateConfig } from "./config"

const Entry = Schema.Struct({
	project: Schema.String,
	path: Schema.String,
	openedAt: Schema.String,
})
const Records = Schema.Array(Entry)
const decode = Schema.decodeUnknownOption(Records)

export const openedProjectFile = "opened-project.json"

// The driver's own record of the projects it opened, one JSON file in its state folder. A file that is missing, unreadable or not what the driver wrote reads as no record, so the driver then discards nothing.
export const OpenedProjectsLive = Layer.effect(
	OpenedProjects,
	Effect.gen(function* () {
		const { statePath } = yield* StateConfig
		const fs = yield* FileSystem.FileSystem
		const file = join(statePath, openedProjectFile)

		const read: Effect.Effect<ReadonlyArray<OpenedProject>> = fs.readFileString(file).pipe(
			Effect.map((text) =>
				Option.getOrElse(
					Option.flatMap(
						Option.liftThrowable(JSON.parse)(text),
						(json): Option.Option<ReadonlyArray<OpenedProject>> => decode(json),
					),
					() => [],
				),
			),
			Effect.orElseSucceed(() => []),
		)
		const write = (records: ReadonlyArray<OpenedProject>) =>
			fs.makeDirectory(dirname(file), { recursive: true }).pipe(
				Effect.andThen(fs.writeFileString(file, `${JSON.stringify(records, null, "\t")}\n`)),
				Effect.catch((error) =>
					Effect.logWarning(`The opened project record could not be written: ${error.message}`),
				),
			)
		const clear = fs.remove(file, { force: true }).pipe(Effect.ignore)

		return OpenedProjects.of({
			record: (opened) =>
				read.pipe(
					Effect.flatMap((records) =>
						write(
							[opened, ...records.filter((each) => each.project !== opened.project)].slice(0, 2),
						),
					),
				),
			current: read.pipe(Effect.map((records) => Option.fromNullishOr(records[0]))),
			all: read,
			clear,
			syncTitle: (mainTitle) =>
				read.pipe(
					Effect.flatMap((records) => {
						const kept = records.filter((each) => showsRecordedProject(mainTitle, each))

						if (kept.length === records.length) return Effect.void

						return kept.length === 0 ? clear : write(kept)
					}),
				),
		})
	}),
)
