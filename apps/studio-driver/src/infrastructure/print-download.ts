import { join } from "node:path"
import { Duration, Effect, FileSystem } from "effect"
import { unzipSync } from "fflate"
import { fileUnavailable } from "../domain/models/failure"
import { slicedPlates } from "../domain/services/print-file"

// Studio names the project after the file, so the file keeps the name the link gives it, in a fresh folder that keeps two prints of one name apart.
export const fileName = (url: URL) => {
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

const downloadLimit = Duration.seconds(60)

// Saves the sliced file from link into a fresh folder under folder, where Studio can open it.
export const downloadPrint = (folder: string, link: string) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const url = yield* Effect.try({
			try: () => new URL(link),
			catch: () => fileUnavailable(`The file link is not a URL: ${link}`),
		})
		const response = yield* Effect.tryPromise({
			try: (signal) => fetch(url, { signal }),
			catch: (error) => fileUnavailable(`The sliced file could not be fetched: ${String(error)}`),
		})

		if (!response.ok)
			return yield* fileUnavailable(
				`The sliced file could not be fetched: the link answered ${response.status}`,
			)

		const bytes = new Uint8Array(
			yield* Effect.tryPromise({
				try: () => response.arrayBuffer(),
				catch: (error) => fileUnavailable(`The sliced file stopped downloading: ${String(error)}`),
			}),
		)
		const names = yield* Effect.try({
			try: () => entryNames(bytes),
			catch: () => fileUnavailable("The sliced file is not a 3MF archive"),
		})

		yield* fs.makeDirectory(folder, { recursive: true })

		const directory = yield* fs.makeTempDirectory({ directory: folder })
		const path = join(directory, fileName(url))

		yield* fs.writeFile(path, bytes)

		return { path, slicedPlates: slicedPlates(names) }
	}).pipe(
		Effect.catchTag("PlatformError", (error) =>
			Effect.fail(fileUnavailable(`The sliced file could not be saved: ${error.message}`)),
		),
		Effect.timeoutOrElse({
			duration: downloadLimit,
			orElse: () =>
				Effect.fail(
					fileUnavailable(
						`The sliced file did not download within ${Duration.toSeconds(downloadLimit)} seconds`,
					),
				),
		}),
	)
