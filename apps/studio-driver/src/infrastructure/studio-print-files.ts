import { tmpdir } from "node:os"
import { join } from "node:path"
import { Duration, Effect, FileSystem, Layer } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { unzipSync } from "fflate"
import { DriverError } from "../domain/services/cua-driver"
import { PrintFiles, slicedPlates } from "../domain/services/print-file"
import { ToolsConfig } from "./config"
import { runProcess } from "./run-process"

const folder = join(tmpdir(), "spooled-studio-driver")

// Studio names the project after the file, so the file keeps the name the link gives it, in a fresh folder that keeps two prints of one name apart.
const fileName = (url: URL) => {
	const last = decodeURIComponent(url.pathname.split("/").at(-1) ?? "")

	return /\.3mf$/iu.test(last) ? last.replace(/[^\w.-]/gu, "_") : "print.gcode.3mf"
}

// Lists the archive's entries without inflating any of them.
const entryNames = (bytes: Uint8Array) => {
	const names: Array<string> = []

	unzipSync(bytes, {
		filter: (file) => {
			names.push(file.name)

			return false
		},
	})

	return names
}

// A second Studio that does not hand the file over would run until stopped, so the wait is bounded and the scope ends the process.
const handOverWait = Duration.seconds(20)

export const StudioPrintFilesLive = Layer.effect(
	PrintFiles,
	Effect.gen(function* () {
		const { studioAppPath } = yield* ToolsConfig
		const fs = yield* FileSystem.FileSystem
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
		const studioProgram = join(studioAppPath, "Contents", "MacOS", "BambuStudio")

		return PrintFiles.of({
			studioInstalled: fs.exists(studioProgram).pipe(Effect.orElseSucceed(() => false)),
			download: (link) =>
				Effect.gen(function* () {
					const url = yield* Effect.try({
						try: () => new URL(link),
						catch: () => new DriverError({ reason: `The file link is not a URL: ${link}` }),
					})
					const response = yield* Effect.tryPromise({
						try: (signal) => fetch(url, { signal }),
						catch: (error) =>
							new DriverError({ reason: `The sliced file could not be fetched: ${String(error)}` }),
					})

					if (!response.ok)
						return yield* new DriverError({
							reason: `The sliced file could not be fetched: the link answered ${response.status}`,
						})

					const bytes = new Uint8Array(
						yield* Effect.tryPromise({
							try: () => response.arrayBuffer(),
							catch: (error) =>
								new DriverError({
									reason: `The sliced file stopped downloading: ${String(error)}`,
								}),
						}),
					)
					const names = yield* Effect.try({
						try: () => entryNames(bytes),
						catch: () => new DriverError({ reason: "The sliced file is not a 3MF archive" }),
					})

					yield* fs.makeDirectory(folder, { recursive: true })

					const directory = yield* fs.makeTempDirectory({ directory: folder })
					const path = join(directory, fileName(url))

					yield* fs.writeFile(path, bytes)

					return { path, slicedPlates: slicedPlates(names) }
				}).pipe(
					Effect.catchTag("PlatformError", (error) =>
						Effect.fail(
							new DriverError({ reason: `The sliced file could not be saved: ${error.message}` }),
						),
					),
				),
			// Studio's "Keep only one Bambu Studio instance" setting is off by default, and with it off a file opened through Finder or launch_app starts a second Studio. --single-instance makes the new process pass the file to the running Studio and exit, whatever the setting.
			openInStudio: (path) =>
				runProcess(studioProgram, ["--single-instance", path]).pipe(
					Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
					Effect.timeoutOrElse({
						duration: handOverWait,
						orElse: () =>
							Effect.fail(
								new DriverError({
									reason: "Studio did not take the file: the new Studio process kept running",
								}),
							),
					}),
					Effect.flatMap((output) =>
						output.exitCode === 0
							? Effect.void
							: Effect.fail(
									new DriverError({
										reason: `Studio did not take the file: ${output.stderr.trim() || `exit code ${output.exitCode}`}`,
									}),
								),
					),
				),
		})
	}),
)
