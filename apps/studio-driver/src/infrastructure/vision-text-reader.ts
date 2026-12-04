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

		const read = (png: Uint8Array) =>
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
			)

		// Vision reads small text well at scale 1, and the Mac backend never asks for a region, so a region is the whole read cut to it.
		return TextReader.of({
			read,
			readRegion: (png, region) =>
				read(png).pipe(
					Effect.map((lines) =>
						lines.filter(
							(line) =>
								line.x >= region.x &&
								line.y >= region.y &&
								line.x + line.width <= region.x + region.width &&
								line.y + line.height <= region.y + region.height,
						),
					),
				),
		})
	}),
)
