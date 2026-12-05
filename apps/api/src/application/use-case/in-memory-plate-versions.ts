import { Effect, Layer } from "effect"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"

const unused = () => Effect.die("not used")

// A plate that has no versions, so a print of it joins none.
export const NoPlateVersionsLive = Layer.succeed(PlateVersionRepository, {
	findByPlate: () => Effect.succeed([]),
	findByPlates: () => Effect.succeed([]),
	findById: unused,
	insert: unused,
	update: unused,
	linkPrint: unused,
	findPicture: unused,
	putPicture: unused,
	removePicture: unused,
})
