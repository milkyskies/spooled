import { Duration, Effect, FileSystem, Layer, Schema } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { DriverError, TextReader } from "../domain/services/cua-driver"
import { TextLine } from "../domain/services/screen-text"
import { ToolsConfig } from "./config"
import { runProcess } from "./run-process"

const Lines = Schema.fromJsonString(Schema.Array(TextLine))

const recognitionLimit = Duration.seconds(20)

// Reads text with macOS Vision through the small Swift helper in ocr/, built by `pnpm build:ocr`.
export const VisionTextReaderLive = Layer.effect(
	TextReader,
	Effect.gen(function* () {
		const { ocrPath } = yield* ToolsConfig
		const fs = yield* FileSystem.FileSystem
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

		return TextReader.of({
			read: (png) =>
				Effect.scoped(
					Effect.gen(function* () {
						const file = yield* fs.makeTempFileScoped({ suffix: ".png" })

						yield* fs.writeFile(file, png)

						const output = yield* runProcess(ocrPath, [file], recognitionLimit)

						if (output.exitCode !== 0)
							return yield* new DriverError({
								reason: `text recognition failed: ${output.stderr.trim()}`,
							})

						return yield* Schema.decodeUnknownEffect(Lines)(output.stdout)
					}),
				).pipe(
					Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
					Effect.catchTags({
						PlatformError: (error) =>
							Effect.fail(new DriverError({ reason: `text recognition failed: ${error.message}` })),
						SchemaError: (error) =>
							Effect.fail(
								new DriverError({ reason: `text recognition answered oddly: ${error.message}` }),
							),
					}),
				),
		})
	}),
)
