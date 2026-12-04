import { Option, Order, Schema } from "effect"

export const StudioWindow = Schema.Struct({
	window_id: Schema.Number,
	title: Schema.String,
	layer: Schema.Number,
	is_on_screen: Schema.Boolean,
	bounds: Schema.Struct({ width: Schema.Number, height: Schema.Number }),
})
export type StudioWindow = typeof StudioWindow.Type

export const infoDialogTitle = "Bambu Studio info"
export const sendDialogTitle = "Send print job"

// Studio keeps its settings, send and import windows alive off screen. The main window is titled after the open project, so it is found by elimination. On Linux the Open Project chooser is larger than the main window.
const secondaryTitles = [
	/^Bambu ?Studio\b/u,
	/^Send print job$/u,
	/^Import /u,
	/^Pre-print check$/u,
	/^Choose one file/u,
]

const isMainCandidate = (window: StudioWindow) =>
	window.layer === 0 &&
	window.title.trim() !== "" &&
	!secondaryTitles.some((pattern) => pattern.test(window.title))

const byOnScreenThenArea = Order.combine(
	Order.mapInput(Order.flip(Order.Boolean), (window: StudioWindow) => window.is_on_screen),
	Order.mapInput(
		Order.flip(Order.Number),
		(window: StudioWindow) => window.bounds.width * window.bounds.height,
	),
)

// GTK's file chooser that Studio's File > Import > Import Configs opens on Linux.
export const importChooserTitle = "Select profile to load:"

export const pickMainWindow = (windows: ReadonlyArray<StudioWindow>) =>
	Option.fromNullishOr(windows.filter(isMainCandidate).toSorted(byOnScreenThenArea)[0])

export const findInfoDialog = (windows: ReadonlyArray<StudioWindow>) =>
	Option.fromNullishOr(
		windows.find((window) => window.is_on_screen && window.title === infoDialogTitle),
	)

export const findSendDialog = (windows: ReadonlyArray<StudioWindow>) =>
	Option.fromNullishOr(
		windows.find((window) => window.is_on_screen && window.title === sendDialogTitle),
	)

// Every other titled window Studio shows on screen is a question or a message, such as the unsaved project prompt. Modal ones, such as Import result, sit above the normal window layer.
export const findOtherDialogs = (windows: ReadonlyArray<StudioWindow>, mainWindowId: number) =>
	windows.filter(
		(window) =>
			window.is_on_screen &&
			window.window_id !== mainWindowId &&
			window.title.trim() !== "" &&
			window.title !== sendDialogTitle,
	)

// The progress window Studio shows while it opens a file. Its Cancel aborts the load, so the driver never answers it.
export const loadingTitle = /^Loading\.{3}$/u

export const isLoadingWindow = (window: StudioWindow) => loadingTitle.test(window.title.trim())

// The dialog Slice plate opens first on a two-nozzle printer on Linux. OK slices with the grouping it shows; Cancel slices nothing.
export const groupingTitle = "Filament grouping"

// Untitled windows on screen, such as the "Successfully synchronized Printer information" toast Studio shows after a load.
export const findToasts = (windows: ReadonlyArray<StudioWindow>, mainWindowId: number) =>
	windows.filter(
		(window) =>
			window.is_on_screen && window.window_id !== mainWindowId && window.title.trim() === "",
	)
