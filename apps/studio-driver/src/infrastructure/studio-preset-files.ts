import { basename, join } from "node:path"
import {
	Duration,
	Effect,
	FileSystem,
	Layer,
	Option,
	type PlatformError,
	Ref,
	Schema,
} from "effect"
import { unzipSync } from "fflate"
import { type FileUnavailable, fileUnavailable } from "../domain/models/failure"
import { type FilamentPreset, PresetFiles } from "../domain/services/preset-files"
import { PresetsConfig } from "./config"

type Json = Readonly<Record<string, unknown>>

// Callers run this inside Effect.try, which turns a file that is not a JSON object into their typed failure.
const parseObject: (text: string) => Json = Schema.decodeUnknownSync(
	Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
)

const presetOf = (fileName: string, settings: Json): FilamentPreset => ({
	name: typeof settings.name === "string" ? settings.name : basename(fileName, ".json"),
	settings,
})

// Studio's import reads every preset in the zip and ignores the bundle_structure.json that its own export adds.
export const presetsInBundle = (bytes: Uint8Array): ReadonlyArray<FilamentPreset> =>
	Object.entries(unzipSync(bytes))
		.filter(([name]) => name.endsWith(".json") && basename(name) !== "bundle_structure.json")
		.map(([name, data]) => presetOf(name, parseObject(new TextDecoder().decode(data))))

// Studio saves the vendor version without leading zeros, such as 2.9.0.89 for 02.09.00.89, and skips an imported preset whose version it cannot read.
export const studioVersion = (vendorVersion: string) =>
	vendorVersion
		.split(".")
		.map((part) => String(Number.parseInt(part, 10)))
		.join(".")

const downloadLimit = Duration.seconds(60)

const templateOnlyKeys = new Set(["name", "instantiation"])

// The folder of the last model or project opened in Studio, where its file panel opens until a config is imported in the session.
export const lastOpenedFolder = (studioConfig: string) =>
	Option.fromNullishOr(
		/"last_opened_folder"\s*:\s*("(?:[^"\\]|\\.)*")/u.exec(studioConfig)?.[1],
	).pipe(
		Option.flatMap((quoted) => Option.liftThrowable(() => String(JSON.parse(quoted)))()),
		Option.filter((folder) => folder !== ""),
	)

export const StudioPresetFilesLive = Layer.effect(
	PresetFiles,
	Effect.gen(function* () {
		const { userPresetsPath, systemPresetsPath, downloadPath, studioConfigPath } =
			yield* PresetsConfig
		const fs = yield* FileSystem.FileSystem
		// After an import Studio's file panel opens in the folder of the imported file until Studio restarts, and Studio writes that folder nowhere.
		const lastPlacedFolder = yield* Ref.make(Option.none<string>())
		const systemFilaments = join(systemPresetsPath, "filament")

		const readJson = (path: string) =>
			fs.readFileString(path).pipe(
				Effect.flatMap((text) =>
					Effect.try({
						try: () => parseObject(text),
						catch: () => fileUnavailable(`${path} is not a preset file Studio wrote`),
					}),
				),
			)

		// A name with a slash, such as Bambu Support For PLA/PETG, cannot be a file name, so the name stored in the file decides.
		const systemFile = (name: string) =>
			Effect.gen(function* () {
				if (!name.includes("/")) {
					const path = join(systemFilaments, `${name}.json`)

					return (yield* fs.exists(path)) ? Option.some(path) : Option.none<string>()
				}

				for (const entry of yield* fs.readDirectory(systemFilaments)) {
					if (!entry.endsWith(".json")) continue

					const path = join(systemFilaments, entry)

					if ((yield* readJson(path)).name === name) return Option.some(path)
				}

				return Option.none<string>()
			})

		// Studio's command line ignores "inherits" and "include", so a system preset read alone falls back to defaults for every key its parents and templates set.
		const resolve = (
			name: string,
		): Effect.Effect<Option.Option<Json>, FileUnavailable | PlatformError.PlatformError> =>
			Effect.gen(function* () {
				const path = yield* systemFile(name)

				if (Option.isNone(path)) return Option.none()

				const { inherits, include, ...own } = yield* readJson(path.value)
				let merged: Record<string, unknown> = {}

				if (typeof inherits === "string" && inherits !== "") {
					const parent = yield* resolve(inherits)

					if (Option.isNone(parent)) return Option.none()

					merged = { ...parent.value }
				}

				for (const template of Array.isArray(include) ? include : []) {
					const found = yield* resolve(String(template))

					if (Option.isNone(found)) return Option.none()

					for (const [key, value] of Object.entries(found.value))
						if (!templateOnlyKeys.has(key)) merged[key] = value
				}

				return Option.some({ ...merged, ...own })
			})

		const unreadable = (what: string) => (error: PlatformError.PlatformError) =>
			Effect.fail(fileUnavailable(`${what}: ${error.message}`))

		return PresetFiles.of({
			download: (link) =>
				Effect.gen(function* () {
					const response = yield* Effect.tryPromise({
						try: (signal) => fetch(new URL(link), { signal }),
						catch: (error) =>
							fileUnavailable(`The preset file could not be fetched: ${String(error)}`),
					})

					if (!response.ok)
						return yield* fileUnavailable(
							`The preset file could not be fetched: the link answered ${response.status}`,
						)

					const bytes = new Uint8Array(
						yield* Effect.tryPromise({
							try: () => response.arrayBuffer(),
							catch: (error) =>
								fileUnavailable(`The preset file stopped downloading: ${String(error)}`),
						}),
					)
					const presets = yield* Effect.try({
						try: () => presetsInBundle(bytes),
						catch: () => fileUnavailable("The preset file is not a zip of preset files"),
					})

					if (presets.length === 0)
						return yield* fileUnavailable("The preset file holds no presets")

					yield* fs.makeDirectory(downloadPath, { recursive: true })

					const path = join(downloadPath, "spooled.bbsflmt")

					yield* fs.writeFile(path, bytes)

					return { path, presets }
				}).pipe(
					Effect.catchTag("PlatformError", unreadable("The preset file could not be saved")),
					Effect.timeoutOrElse({
						duration: downloadLimit,
						orElse: () =>
							Effect.fail(
								fileUnavailable(
									`The preset file did not download within ${Duration.toSeconds(downloadLimit)} seconds`,
								),
							),
					}),
				),
			readStudioConfig: fs.readFileString(studioConfigPath).pipe(
				Effect.map(Option.some),
				Effect.orElseSucceed(() => Option.none<string>()),
			),
			placeForPanel: (path, folderName) =>
				Effect.gen(function* () {
					const studioConfig = yield* fs
						.readFileString(studioConfigPath)
						.pipe(Effect.orElseSucceed(() => ""))
					const remembered = [
						...Option.toArray(yield* Ref.get(lastPlacedFolder)),
						...Option.toArray(lastOpenedFolder(studioConfig)),
					]
					const folder = remembered.find((candidate) => basename(candidate) === folderName)

					if (folder === undefined) return Option.none<string>()

					const placed = join(folder, `spooled-presets-${Date.now()}.bbsflmt`)

					yield* fs.copyFile(path, placed)
					yield* Ref.set(lastPlacedFolder, Option.some(folder))

					return Option.some(placed)
				}).pipe(
					Effect.catchTag(
						"PlatformError",
						unreadable("The preset file could not be put where Studio's file panel looks"),
					),
				),
			removePlaced: (path) => fs.remove(path).pipe(Effect.ignore),
			userPresets: Effect.gen(function* () {
				const presets: Array<FilamentPreset> = []

				for (const account of yield* fs.readDirectory(userPresetsPath)) {
					const folder = join(userPresetsPath, account, "filament", "base")

					if (!(yield* fs.exists(folder))) continue

					for (const entry of (yield* fs.readDirectory(folder)).toSorted()) {
						if (!entry.endsWith(".json")) continue

						presets.push(presetOf(entry, yield* readJson(join(folder, entry))))
					}
				}

				return presets
			}).pipe(
				Effect.catchTag("PlatformError", unreadable("Studio's user presets could not be read")),
			),
			systemPreset: (name) =>
				Effect.gen(function* () {
					const vendor = yield* readJson(`${systemPresetsPath}.json`)
					const settings = yield* resolve(name)

					return Option.map(settings, (found) => ({
						version: studioVersion(String(vendor.version)),
						settings: found,
					}))
				}).pipe(
					Effect.catchTag("PlatformError", unreadable("Studio's system presets could not be read")),
				),
		})
	}),
)
