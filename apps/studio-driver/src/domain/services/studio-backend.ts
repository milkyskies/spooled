import { Context } from "effect"

export type StudioBackendShape = {
	// Studio 2.9.2 on Linux leaves "Print plate" out of AT-SPI, so that backend reads the print button from a screenshot of the main window.
	readonly printButton: "tree" | "screen"
	// The Mac's file panel takes a file from a folder it remembers. GTK's chooser on Linux takes an absolute path.
	readonly fileChooser: "folder-panel" | "path"
	// On Linux the AMS slots are painted and not in AT-SPI, so they are read from a screenshot.
	readonly slotFinder: "tree" | "screen"
	// RapidOCR misses small text at scale 1, so the Linux backend also reads the Control and AMS panels enlarged 2x.
	readonly zoomReads: boolean
	// Studio on Linux opens a file that holds its meshes on Prepare, unsliced, so print-prepare slices the plate there. On the Mac a greyed Print plate fails the print.
	readonly slicesUnslicedPlate: boolean
	// What a StudioMissing failure tells the owner to do when its caller has nothing more precise.
	readonly startStudioFix: string
}

// What differs between Studio on macOS and on Linux that the use cases must know.
export class StudioBackend extends Context.Service<StudioBackend, StudioBackendShape>()(
	"StudioBackend",
) {}

export const macBackend: StudioBackendShape = {
	printButton: "tree",
	fileChooser: "folder-panel",
	slotFinder: "tree",
	zoomReads: false,
	slicesUnslicedPlate: false,
	startStudioFix: "Start Bambu Studio on the Mac, sign in, and leave its main window open",
}

export const linuxBackend: StudioBackendShape = {
	printButton: "screen",
	fileChooser: "path",
	slotFinder: "screen",
	zoomReads: true,
	slicesUnslicedPlate: true,
	startStudioFix:
		"Restart Studio on ceres with `systemctl --user restart spooled-studio-session`, then check `/health` shows signedIn true",
}
