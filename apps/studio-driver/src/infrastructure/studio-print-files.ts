import { join } from "node:path"
import { Duration, Effect, FileSystem, Layer } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { notConfirmed } from "../domain/models/failure"
import { PrintFiles } from "../domain/services/print-file"
import { PrintsConfig, ToolsConfig } from "./config"
import { downloadPrint } from "./print-download"
import { runProcess } from "./run-process"

// A second Studio that does not hand the file over would run until stopped, so the wait is bounded and the driver kills the process.
const handOverWait = Duration.seconds(20)

export const StudioPrintFilesLive = Layer.effect(
	PrintFiles,
	Effect.gen(function* () {
		const { studioAppPath } = yield* ToolsConfig
		const { printsPath } = yield* PrintsConfig
		const fs = yield* FileSystem.FileSystem
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
		const studioProgram = join(studioAppPath, "Contents", "MacOS", "BambuStudio")

		return PrintFiles.of({
			studioInstalled: fs.exists(studioProgram).pipe(Effect.orElseSucceed(() => false)),
			download: (link) =>
				downloadPrint(printsPath, link).pipe(Effect.provideService(FileSystem.FileSystem, fs)),
			// Studio's "Keep only one Bambu Studio instance" setting is off by default, and with it off a file opened through Finder or launch_app starts a second Studio. --single-instance makes the new process pass the file to the running Studio and exit, whatever the setting.
			openInStudio: (path) =>
				runProcess(
					studioProgram,
					["--single-instance", path],
					Duration.sum(handOverWait, Duration.seconds(1)),
				).pipe(
					Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
					Effect.timeoutOrElse({
						duration: handOverWait,
						orElse: () =>
							Effect.fail(
								notConfirmed("Studio did not take the file: the new Studio process kept running"),
							),
					}),
					Effect.flatMap((output) =>
						output.exitCode === 0
							? Effect.void
							: Effect.fail(
									notConfirmed("Studio did not take the file", {
										studio: output.stderr.trim() || `exit code ${output.exitCode}`,
									}),
								),
					),
				),
		})
	}),
)
