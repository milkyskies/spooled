import { Option } from "effect"
import { unzipSync } from "fflate"
import { slicedPlateNumbers } from "./sliced-file-fingerprint"

export type PlatePicture = {
	readonly plateNumber: number
	readonly png: Uint8Array
}

// Studio saves a coloured view of each plate as plate_<n>.png. A kept file is sliced for one plate, so the lowest sliced plate number names it.
export const readPlatePicture = (archive: Uint8Array): Option.Option<PlatePicture> =>
	Option.fromNullishOr(slicedPlateNumbers(archive)[0]).pipe(
		Option.flatMap((plateNumber) => {
			const name = `Metadata/plate_${plateNumber}.png`

			return Option.liftThrowable(() =>
				unzipSync(archive, { filter: (file) => file.name === name }),
			)().pipe(
				Option.flatMap((entries) => Option.fromNullishOr(entries[name])),
				Option.map((png) => ({ plateNumber, png })),
			)
		}),
	)
