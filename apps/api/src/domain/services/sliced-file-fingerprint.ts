import { createHash } from "node:crypto"
import { Option } from "effect"
import { unzipSync } from "fflate"

const gcodeEntry = /^Metadata\/plate_(\d+)\.gcode$/

const sha256 = (data: Uint8Array | string): string =>
	createHash("sha256").update(data).digest("hex")

// The fingerprint of a sliced 3MF is a hash of its G-code parts, by name, size and content. The wrapper around them (the model, the thumbnails, the settings) is left out, so the same layers sent twice are one slice. None means the bytes are not a 3MF with G-code in it.
export const slicedFileFingerprint = (bytes: Uint8Array): Option.Option<string> => {
	const parts = Option.liftThrowable(() =>
		unzipSync(bytes, { filter: (entry) => gcodeEntry.test(entry.name) }),
	)()

	return Option.flatMap(parts, (entries) => {
		const names = Object.keys(entries).sort()

		return names.length === 0
			? Option.none()
			: Option.some(
					sha256(
						names
							.map((name) => {
								const data = entries[name] ?? new Uint8Array()

								return `${name}\0${data.length}\0${sha256(data)}\n`
							})
							.join(""),
					),
				)
	})
}

// The plate numbers inside a sliced 3MF that carry G-code, lowest first. Empty when the bytes are not a 3MF.
export const slicedPlateNumbers = (bytes: Uint8Array): ReadonlyArray<number> => {
	const names = Option.liftThrowable(() =>
		Object.keys(unzipSync(bytes, { filter: (entry) => gcodeEntry.test(entry.name) })),
	)()

	return Option.getOrElse(names, () => [])
		.map((name) => Number(gcodeEntry.exec(name)?.[1]))
		.filter(Number.isInteger)
		.toSorted((a, b) => a - b)
}
