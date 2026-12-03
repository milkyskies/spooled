import { basename, join } from "node:path"
import { Effect, FileSystem, Layer, Option, type PlatformError } from "effect"
import { unzipSync } from "fflate"
import { type FileUnavailable, fileUnavailable } from "../domain/models/failure"
import { type FilamentPreset, PresetFiles } from "../domain/services/preset-files"
import { PresetsConfig } from "./config"

type Json = Readonly<Record<string, unknown>>

const isObject = (value: unknown): value is Json =>
	typeof value === "object" && value !== null && !Array.isArray(value)

const parseObject = (text: string) => {
	const value: unknown = JSON.parse(text)

	if (!isObject(value)) throw new Error("not a JSON object")

	return value
}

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

const templateOnlyKeys = new Set(["name", "instantiation"])

export const StudioPresetFilesLive = Layer.effect(
	PresetFiles,
	Effect.gen(function* () {
		const { userPresetsPath, systemPresetsPath, downloadPath } = yield* PresetsConfig
		const fs = yield* FileSystem.FileSystem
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
				}).pipe(Effect.catchTag("PlatformError", unreadable("The preset file could not be saved"))),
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
			}).pipe(Effect.catchTag("PlatformError", unreadable("Studio's user presets could not be read"))),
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
