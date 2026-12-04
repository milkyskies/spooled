import { BunServices } from "@effect/platform-bun"
import { Layer } from "effect"
import { DriverTiming, defaultTiming } from "./domain/services/driver-timing"
import { CuaDriverLive } from "./infrastructure/cua-driver-cli"
import { FolderEvidenceLive } from "./infrastructure/folder-evidence"
import { IoregScreenSessionLive } from "./infrastructure/ioreg-screen-session"
import {
	IdGeneratorLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
} from "./infrastructure/memory-command-store"
import { StudioPresetFilesLive } from "./infrastructure/studio-preset-files"
import { StudioPrintFilesLive } from "./infrastructure/studio-print-files"
import { SystemEventsLive } from "./infrastructure/system-events"
import { VisionTextReaderLive } from "./infrastructure/vision-text-reader"

export const StudioLive = Layer.mergeAll(
	CuaDriverLive,
	VisionTextReaderLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
	IdGeneratorLive,
	StudioPrintFilesLive,
	StudioPresetFilesLive,
	SystemEventsLive,
	IoregScreenSessionLive,
	Layer.succeed(DriverTiming, defaultTiming),
).pipe(
	Layer.provideMerge(FolderEvidenceLive.pipe(Layer.provide(CuaDriverLive))),
	Layer.provide(BunServices.layer),
)
