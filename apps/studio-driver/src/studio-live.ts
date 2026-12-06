import { BunServices } from "@effect/platform-bun"
import { Layer } from "effect"
import { DriverTiming, defaultTiming } from "./domain/services/driver-timing"
import { linuxBackend, macBackend, StudioBackend } from "./domain/services/studio-backend"
import { backend } from "./infrastructure/config"
import { CuaDriverLive } from "./infrastructure/cua-driver-cli"
import { DesktopHelperLive } from "./infrastructure/desktop-helper"
import { ErrorInboxLive } from "./infrastructure/error-inbox/error-inbox-live"
import { FolderEvidenceLive } from "./infrastructure/folder-evidence"
import { IoregScreenSessionLive } from "./infrastructure/ioreg-screen-session"
import {
	LinuxAppControlsLive,
	LinuxCuaDriverLive,
	UnlockedScreenSessionLive,
} from "./infrastructure/linux-desktop"
import { LinuxPrintFilesLive } from "./infrastructure/linux-print-files"
import {
	IdGeneratorLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
} from "./infrastructure/memory-command-store"
import { OpenedProjectsLive } from "./infrastructure/opened-project-file"
import { RapidOcrTextReaderLive } from "./infrastructure/rapid-ocr-text-reader"
import { StudioPresetFilesLive } from "./infrastructure/studio-preset-files"
import { StudioPrintFilesLive } from "./infrastructure/studio-print-files"
import { SystemEventsLive } from "./infrastructure/system-events"
import { VisionTextReaderLive } from "./infrastructure/vision-text-reader"

const TimingLive = Layer.succeed(DriverTiming, defaultTiming)

// cua-driver, Vision and System Events drive the desktop Studio on the Mac.
const MacDesktopLive = Layer.mergeAll(
	CuaDriverLive,
	VisionTextReaderLive,
	StudioPrintFilesLive,
	SystemEventsLive,
	IoregScreenSessionLive,
	Layer.succeed(StudioBackend, macBackend),
)

// One helper process, linux/helper/studio_desktop.py, drives the flatpak Studio on display :77.
const LinuxDesktopLive = Layer.mergeAll(
	LinuxCuaDriverLive,
	RapidOcrTextReaderLive,
	LinuxPrintFilesLive.pipe(
		Layer.provide([LinuxCuaDriverLive, RapidOcrTextReaderLive, LinuxAppControlsLive]),
	),
	LinuxAppControlsLive,
	UnlockedScreenSessionLive,
	Layer.succeed(StudioBackend, linuxBackend),
).pipe(Layer.provide([DesktopHelperLive, TimingLive, OpenedProjectsLive]))

const DesktopLive = backend === "linux" ? LinuxDesktopLive : MacDesktopLive

export const StudioLive = Layer.mergeAll(
	DesktopLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
	IdGeneratorLive,
	StudioPresetFilesLive,
	OpenedProjectsLive,
	TimingLive,
	ErrorInboxLive,
).pipe(
	Layer.provideMerge(FolderEvidenceLive.pipe(Layer.provide(DesktopLive))),
	Layer.provide(BunServices.layer),
)
