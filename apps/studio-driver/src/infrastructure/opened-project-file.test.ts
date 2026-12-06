import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, FileSystem, Layer, Option } from "effect"
import { OpenedProjects } from "../domain/services/opened-project"
import { OpenedProjectsLive, openedProjectFile } from "./opened-project-file"

const withFolder = <A, E, R>(use: (folder: string) => Effect.Effect<A, E, R>) => {
	const folder = mkdtempSync(join(tmpdir(), "opened-project-"))
	const layer = OpenedProjectsLive.pipe(
		Layer.provideMerge(BunServices.layer),
		Layer.provide(
			ConfigProvider.layer(ConfigProvider.fromUnknown({ STUDIO_DRIVER_STATE_PATH: folder })),
		),
	)

	return use(folder).pipe(Effect.provide(layer))
}

const hook = { project: "hook", path: "/p/hook.gcode.3mf", openedAt: "2026-12-06T05:00:00.000Z" }
const cup = { project: "cup", path: "/p/cup.gcode.3mf", openedAt: "2026-12-06T06:00:00.000Z" }

describe("the driver's record of the project it opened", () => {
	it.live("reads as none before anything is recorded", () =>
		withFolder(() =>
			Effect.gen(function* () {
				expect(yield* OpenedProjects.use((opened) => opened.all)).toEqual([])
				expect(yield* OpenedProjects.use((opened) => opened.current)).toEqual(Option.none())
			}),
		),
	)

	it.live("keeps the project it replaced, so the prompt about the old one can be answered", () =>
		withFolder(() =>
			Effect.gen(function* () {
				const opened = yield* OpenedProjects

				yield* opened.record(hook)
				yield* opened.record(cup)

				expect(yield* opened.all).toEqual([cup, hook])
				expect(yield* opened.current).toEqual(Option.some(cup))
			}),
		),
	)

	it.live("deletes a record once the main window shows another project", () =>
		withFolder((folder) =>
			Effect.gen(function* () {
				const opened = yield* OpenedProjects
				const fs = yield* FileSystem.FileSystem

				yield* opened.record(hook)
				yield* opened.syncTitle("* hook")

				expect(yield* opened.all).toEqual([hook])

				yield* opened.syncTitle("Untitled")

				expect(yield* opened.all).toEqual([])
				expect(yield* fs.exists(join(folder, openedProjectFile))).toBe(false)
			}),
		),
	)

	it.live("reads a file it did not write as none", () =>
		withFolder((folder) =>
			Effect.gen(function* () {
				const fs = yield* FileSystem.FileSystem

				yield* fs.writeFileString(join(folder, openedProjectFile), "not json")

				expect(yield* OpenedProjects.use((opened) => opened.all)).toEqual([])
			}),
		),
	)
})
