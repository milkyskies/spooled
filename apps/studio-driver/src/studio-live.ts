import { BunServices } from "@effect/platform-bun"
import { Layer } from "effect"
import { DriverTiming, defaultTiming } from "./domain/services/driver-timing"
import { CuaDriverLive } from "./infrastructure/cua-driver-cli"
import {
	IdGeneratorLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
} from "./infrastructure/memory-command-store"
import { StudioPrintFilesLive } from "./infrastructure/studio-print-files"
import { VisionTextReaderLive } from "./infrastructure/vision-text-reader"

export const StudioLive = Layer.mergeAll(
	CuaDriverLive,
	VisionTextReaderLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
	IdGeneratorLive,
	StudioPrintFilesLive,
	Layer.succeed(DriverTiming, defaultTiming),
).pipe(Layer.provide(BunServices.layer))
