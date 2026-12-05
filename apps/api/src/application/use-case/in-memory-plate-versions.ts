import { Effect, Layer, Option } from "effect"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"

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

// No kept file is ever linked, because a plate with no versions has no pinned version to print.
export const NoSlicedFilesLive = Layer.succeed(SlicedFileRepository, {
	store: unused,
	storeLoose: unused,
	findForPlate: () => Effect.succeed([]),
	findForPlateAt: () => Effect.succeed(Option.none()),
	find: () => Effect.succeed(Option.none()),
	linkJob: unused,
	findForJob: () => Effect.succeed(Option.none()),
})
