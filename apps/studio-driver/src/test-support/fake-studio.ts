import { readFileSync } from "node:fs"
import { Duration, Effect, Layer, Option, Schema } from "effect"
import { PNG } from "pngjs"
import { importMenu, managerMenu, managerTitle } from "../application/use-case/presets"
import { findSlotButton, settingTitle } from "../application/use-case/slot-button"
import { pencilPoint, selectTitle } from "../application/use-case/slot-set"
import { parseAxTree } from "../domain/models/ax-element"
import { fileUnavailable, type PermissionMissing } from "../domain/models/failure"
import { infoDialogTitle, StudioWindow, sendDialogTitle } from "../domain/models/studio-window"
import {
	AppControls,
	type Checkbox,
	type Frame,
	type OpenPanel,
} from "../domain/services/app-controls"
import { CuaDriver, DriverError, type Screenshot, TextReader } from "../domain/services/cua-driver"
import { DriverTiming } from "../domain/services/driver-timing"
import { ErrorInbox } from "../domain/services/error-inbox"
import { Evidence } from "../domain/services/evidence"
import {
	type OpenedProject,
	OpenedProjects,
	showsRecordedProject,
} from "../domain/services/opened-project"
import { type FilamentPreset, PresetFiles } from "../domain/services/preset-files"
import { PrintFiles } from "../domain/services/print-file"
import { ScreenSession } from "../domain/services/screen-session"
import { clickPoint, findSlotsOnScreen, TextLine } from "../domain/services/screen-text"
import { linuxBackend, macBackend, StudioBackend } from "../domain/services/studio-backend"
import {
	IdGeneratorLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
} from "../infrastructure/memory-command-store"
import { pngSize } from "../infrastructure/png-size"
import { preprintCheckShot, sendReadyShot } from "./print-dialogs"

function textLineOf(text: string, x: number, y: number, width: number, height: number): TextLine {
	return { text, x, y, width, height }
}

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url))

const ocrFixture = (name: string) =>
	Schema.decodeUnknownSync(Schema.Array(TextLine))(JSON.parse(fixture(name).toString("utf8")))

export const studioPid = 41756
export const mainWindowId = 30934
export const dialogWindowId = 31600
// Studio's own Send print job window, hidden in windows.json until a print opens it.
export const sendWindowId = 31427
// A second Send print job window Studio keeps unmapped between prints, which only a lookup by name finds on Linux.
export const staleSendWindowId = 31428
export const downloadedPath = "/tmp/spooled-studio-driver/hook.gcode.3mf"
export const presetDownloadPath = "/tmp/spooled/spooled.bbsflmt"

export const devicePrintingTree = fixture("device-printing.tree.md").toString("utf8")
export const prepareTabTree = fixture("prepare-tab.tree.md").toString("utf8")
// The Device page of 2026-12-04 with the printer idle after a print and no slot selected, so Load and Unload are greyed out.
export const deviceIdleTree = fixture("device-idle.tree.md").toString("utf8")
// The idle Device page of the first real slot-set, which failed because Vision did not read the slot names drawn inside their round icons.
// Studio's tree after its accessibility lost every window on 2026-12-04: the application nests in itself and only menu bars remain.
export const noWindowsTree = fixture("studio-no-windows.tree.md").toString("utf8")
export const deviceSlotSetTree = fixture("device-slot-set.tree.md").toString("utf8")

// The printing Device page of 2026-12-04 as Studio really listed it: WebKit filled in the Control panel only down to the right nozzle, so the bed, chamber, fan and speed are missing from the tree.
export const devicePartialTree = fixture("device-printing-partial.tree.md").toString("utf8")
export const devicePartialLines = ocrFixture("device-printing-partial.ocr.json")

// The Linux Device page of 2026-12-07 during a real print, as saved by the skip that found no Parts Skip button: Studio lists it as a panel.
export const deviceSkipTree = fixture("linux/device-printing-skip.tree.md").toString("utf8")
export const skipButtonIndex = 51
export const skipWindowId = 32100
export const skipConfirmWindowId = 32200
// A window of another title that a press of the skip opens.
export const otherWindowId = 32600

const savedWindows = Schema.decodeUnknownSync(
	Schema.Struct({ windows: Schema.Array(StudioWindow) }),
)(JSON.parse(fixture("windows.json").toString("utf8"))).windows

export type Shot = Screenshot & { readonly lines: ReadonlyArray<TextLine> }

// The Device page in the light theme, read by Vision on 2026-12-03 during a print. Only its text is kept.
export const devicePageLines = ocrFixture("device-printing.ocr.json")

// The Device page in the dark theme on 2026-12-03, with the camera video blanked out except its Live badge.
export const cameraPlayingShot: Shot = {
	png: new Uint8Array(fixture("camera-playing.png")),
	width: 1880,
	height: 1140,
	lines: ocrFixture("camera-playing.ocr.json"),
}

// The same page after its Camera panel's stop button was clicked.
export const cameraStoppedShot: Shot = {
	png: new Uint8Array(fixture("camera-stopped.png")),
	width: 1880,
	height: 1140,
	lines: ocrFixture("camera-stopped.ocr.json"),
}

// The fake reader finds a shot's lines by its PNG, so the recorded page gets bytes of its own. Only its text was kept.
export const devicePartialShot: Shot = {
	png: new Uint8Array([7, 7, 7]),
	width: 2984,
	height: 1858,
	lines: devicePartialLines,
}

// The confirmation Studio opened when Lamp was pressed during a print, the only "Bambu Studio info" dialog seen so far.
export const lightDialogShot: Shot = {
	png: new Uint8Array(fixture("light-dialog.png")),
	width: 1738,
	height: 398,
	lines: ocrFixture("light-dialog.ocr.json"),
}

const shotFixture = (name: string): Shot => {
	const png = new Uint8Array(fixture(`${name}.png`))

	return { png, ...pngSize(png), lines: ocrFixture(`${name}.ocr.json`) }
}

// Studio's preset windows as they looked on 2026-12-03, saved while the driver imported and deleted a throwaway preset.
// The Linux Device page with the main window at 1918x1050, talos idle, no slot selected: Load and Unload are greyed. Its lines are the union of RapidOCR's scale 1 read and the 2x reads of the Control and AMS panels.
export const deviceIdleWideShot: Shot = {
	png: new Uint8Array(fixture("linux/device-idle-wide.png")),
	width: 1918,
	height: 1050,
	lines: ocrFixture("linux/device-idle-wide.ocr.json"),
}

// The Linux Device page on 2026-12-04 at 17:01, all four AMS slots empty and A2 selected, saved as evidence of a slot-set that found no A2. RapidOCR reads A2's and A3's boxes as one line, "Empty Empty".
export const deviceAllEmptyShot: Shot = {
	png: new Uint8Array(fixture("linux/device-slot-set-empty.png")),
	width: 1918,
	height: 1050,
	lines: ocrFixture("linux/device-slot-set-empty.ocr.json"),
}

// The Linux Device page on 2026-12-04 at 17:21, black PETG in A2 (selected) and white PETG in A3, saved as evidence of the first live slot-set on ceres: clicking A2's box selected it and opened nothing.
export const deviceA2BlackShot: Shot = {
	png: new Uint8Array(fixture("linux/device-slot-set-a2.png")),
	width: 1918,
	height: 1050,
	lines: ocrFixture("linux/device-slot-set-a2.ocr.json"),
}

// The same page at the session's default 1198x773, which cuts off Ext, Unload and Load.
export const deviceIdleNarrowLines = ocrFixture("linux/device-idle.ocr.json")

// The Linux Prepare tab of Holder v2 on 2026-12-04, opened unsliced: Slice plate green, Print plate grey. RapidOCR read it at scale 1.
export const prepareUnslicedShot = shotFixture("linux/prepare-unsliced")

// Studio's Filament grouping dialog on Linux, which Slice plate opens on a two-nozzle printer, with the project's Custom grouping.
export const filamentGroupingShot = shotFixture("linux/filament-grouping")

// Studio's Send print job dialog on Linux on 2026-12-05, painted after the driver raised it, with the Flow Dynamics Calibration notice. RapidOCR read it at scale 1.
export const sendNoticeShot = shotFixture("linux/send-calibration-notice")

// A synthetic all-black capture of the same size: the Send dialog as Xvfb shows it before Studio paints it. RapidOCR reads nothing in it.
const sendBlackPng = new Uint8Array(fixture("linux/send-dialog-black.png"))
export const sendBlackShot: Shot = { png: sendBlackPng, ...pngSize(sendBlackPng), lines: [] }

// Studio's answer to Stop on Linux, read on 2026-12-06 23:16: "Cancel print", with Yes and No drawn and no AT-SPI buttons.
export const cancelPrintShot = shotFixture("linux/cancel-print")

// The "Error" window Studio showed after the stop at 23:59 the same day: "The task was canceled.", no buttons.
export const taskCanceledShot = shotFixture("linux/task-canceled")

// Studio's two dialogs for a file it could not read, on 2026-12-11: "Bambu Studio error" with OK, then "Warning" with Yes.
export const loadFailedShot = shotFixture("linux/load-failed")
export const noGeometryShot = shotFixture("linux/no-geometry")

// The unsaved project prompt of that day, painted (05:29) and black (00:00 the next day, when RapidOCR read nothing).
export const unsavedPromptShot = shotFixture("linux/unsaved-prompt")
export const unsavedPromptBlackShot = shotFixture("linux/unsaved-prompt-black")

// The same dialog as OCR might read it without its OK, or without either button. Each copy gets bytes of its own, because the fake reader finds a shot's lines by its PNG.
export const groupingNoOkShot: Shot = {
	...filamentGroupingShot,
	png: new Uint8Array(filamentGroupingShot.png),
	lines: filamentGroupingShot.lines.filter((line) => line.text !== "OK"),
}
export const groupingNoButtonsShot: Shot = {
	...filamentGroupingShot,
	png: new Uint8Array(filamentGroupingShot.png),
	lines: filamentGroupingShot.lines.filter((line) => line.text !== "OK" && line.text !== "Cancel"),
}

export const managerPrinterShot = shotFixture("presets/manager-printer-tab")
export const managerFilamentShot = shotFixture("presets/manager-filament-tab")
export const managerFilamentTree = fixture("presets/manager-filament-tab.tree.md").toString("utf8")
export const deleteConfirmShot = shotFixture("presets/delete-confirm")
export const overwriteShot = shotFixture("presets/overwrite-config")
export const importResultShot = shotFixture("presets/import-result")

export const speedWindowId = 32100
export const loadingWindowId = 32400
export const toastWindowId = 32500
export const speedPopupSize = { width: 720, height: 160 }
// The element indexes of the recorded Device page: the speed button and the four temperature fields.
export const deviceIndex = {
	speed: 25,
	leftNozzle: 8,
	rightNozzle: 14,
	bed: 18,
	chamber: 22,
}

export const managerWindowId = 31700
export const panelWindowId = 31800
export const settingWindowId = 31900
export const pickerWindowId = 32000

const textLine = (text: string, x: number, y: number, width: number, height = 28): TextLine => ({
	text,
	x,
	y,
	width,
	height,
})

const heaterTarget = /([/|]\s*)\d{1,3}/u

const blankPng = (() => {
	const image = new PNG({ width: 700, height: 500 })

	image.data.fill(60)

	return PNG.sync.write(image)
})()

// A drawn window the fake reads back by its text alone. Each shot gets its own bytes, because the fake reader finds a shot's lines by its PNG.
const drawnShot = (lines: ReadonlyArray<TextLine>): Shot => ({
	png: new Uint8Array(blankPng),
	width: 700,
	height: 500,
	lines,
})

export const slotNames = ["A1", "A2", "A3", "A4", "Ext"] as const

// Where System Events placed each slot's button on the real Device tab on 2026-12-04, in points from the window's corner. The empty slot A1 reported the frame of its name above it.
export const realSlotFrames: ReadonlyMap<string, ReadonlyArray<Frame>> = new Map([
	[
		"A1",
		[
			{ x: 930, y: 507, width: 28, height: 28 },
			{ x: 930, y: 507, width: 28, height: 28 },
		],
	],
	["A2", [{ x: 993, y: 507, width: 28, height: 28 }]],
	["A2 PETG", [{ x: 981, y: 547, width: 52, height: 80 }]],
	["A3 PETG", [{ x: 1044, y: 547, width: 52, height: 80 }]],
	["Ext PLA", [{ x: 1299, y: 547, width: 52, height: 80 }]],
])

// Vision misreads Japanese in Studio's small text, and keeps the Latin words.
const garbled = (text: string) => text.replace(/[^ -~]+/gu, "#")

// The checkboxes of the Filament presets tab as the saved accessibility tree lists them: each AXCheckBox takes its label from the AXStaticText that follows it.
export const checkboxesOf = (tree: string): Array<Checkbox> => {
	const rows = tree.split("\n")

	return rows.flatMap((row, index) => {
		if (!row.includes("AXCheckBox")) return []

		const label = /AXStaticText = "([^"]*)"/u.exec(rows[index + 1] ?? "")?.[1] ?? ""

		return [{ label, ticked: false }]
	})
}

const isPresetRow = (box: Checkbox) => box.label.includes(" @")

// Studio ticks a filament's group row by itself when every preset under it is ticked.
const followGroups = (rows: Array<Checkbox>) => {
	for (let index = 0; index < rows.length; index++) {
		const row = rows[index]

		if (row === undefined || isPresetRow(row) || row.label === "" || row.label === "Select All")
			continue

		const children: Array<Checkbox> = []

		for (let next = index + 1; next < rows.length; next++) {
			const child = rows[next]

			if (child === undefined || !isPresetRow(child)) break

			children.push(child)
		}

		rows[index] = { ...row, ticked: children.length > 0 && children.every((child) => child.ticked) }
	}
}

export const heldPresetsOf = (rows: ReadonlyArray<Checkbox>): Array<FilamentPreset> =>
	rows
		.filter(isPresetRow)
		.map((row, index) => ({ name: row.label, settings: { filament_id: `P0000${index}` } }))

// What the Linux Prepare or Preview tab shows after a load: whether Print plate is green, what the slice button reads and whether it is green, and Studio's progress while it slices.
export type PlaterState =
	| "sliced"
	| "sliced-slice-all"
	| "idle"
	| "idle-slice-all"
	| "slicing"
	| "unknown"

// One state of the plate, held for a number of main window screenshots, or for forMs from its first screenshot, or for good when both are left out.
export type PlaterStep = {
	readonly shows: PlaterState
	readonly reads?: number
	readonly forMs?: number
}

const platerWidth = 1918
const platerHeight = 130
const studioGreen = [0, 174, 66] as const
const buttonGrey = [107, 107, 107] as const

// The slice and print buttons where RapidOCR read them on prepare-unsliced.png.
export const platerSliceLine: TextLine = textLineOf("Slice plate", 1676, 38, 77, 21)
export const platerPrintLine: TextLine = textLineOf("Printplate", 1817, 37, 78, 23)

const platerShots = new Map<PlaterState, Shot>()

// A strip of the main window's top: the tab bar with the two buttons, a line of the sidebar and two lines drawn on the 3D canvas.
export const platerShot = (state: PlaterState): Shot => {
	const known = platerShots.get(state)

	if (known !== undefined) return known

	const printGreen = state === "sliced" || state === "sliced-slice-all"
	const sliceLabel = state.endsWith("slice-all") ? "Slice all" : "Slice plate"
	const buttons =
		state === "unknown"
			? []
			: [
					{
						line: { ...platerSliceLine, text: sliceLabel },
						colour: state === "slicing" ? buttonGrey : studioGreen,
					},
					{ line: platerPrintLine, colour: printGreen ? studioGreen : buttonGrey },
				]
	const image = new PNG({ width: platerWidth, height: platerHeight })

	for (let offset = 0; offset < image.data.length; offset += 4) {
		image.data[offset] = 40
		image.data[offset + 1] = 40
		image.data[offset + 2] = 44
		image.data[offset + 3] = 255
	}

	for (const { line, colour } of buttons)
		for (let y = line.y; y < line.y + line.height; y++)
			for (let x = line.x; x < line.x + line.width; x++) {
				const offset = (y * platerWidth + x) * 4

				image.data[offset] = colour[0]
				image.data[offset + 1] = colour[1]
				image.data[offset + 2] = colour[2]
			}

	const shot: Shot = {
		png: new Uint8Array(PNG.sync.write(image)),
		width: platerWidth,
		height: platerHeight,
		lines: [
			textLineOf("Prepare", 115, 38, 60, 21),
			textLineOf("Device", 443, 38, 53, 21),
			...buttons.map(({ line }) => line),
			textLineOf("Printer", 36, 80, 54, 20),
			textLineOf("Left nozzle only", 695, 70, 72, 20),
			textLineOf("Process", 28, 100, 65, 21),
			textLineOf("Object overlaps the plate edge", 900, 95, 200, 20),
			...(state === "slicing" ? [textLineOf("Slicing... 45%", 1500, 100, 120, 20)] : []),
		],
	}

	platerShots.set(state, shot)

	return shot
}

// A message Studio raises in the middle of a slice, with OK and Cancel.
export const slicingQuestionShot: Shot = {
	png: new Uint8Array(PNG.sync.write(new PNG({ width: 400, height: 150 }))),
	width: 400,
	height: 150,
	lines: [
		textLineOf("Some objects are too close to each other.", 20, 30, 300, 20),
		textLineOf("OK", 200, 110, 30, 20),
		textLineOf("Cancel", 280, 110, 60, 20),
	],
}

const loadingShot: Shot = {
	png: new Uint8Array(PNG.sync.write(new PNG({ width: 300, height: 100 }))),
	width: 300,
	height: 100,
	lines: [
		textLineOf("Loading file: print.gcode.3mf", 20, 20, 220, 20),
		textLineOf("Cancel", 200, 70, 60, 20),
	],
}

const toastShot: Shot = {
	png: new Uint8Array(PNG.sync.write(new PNG({ width: 360, height: 90 }))),
	width: 360,
	height: 90,
	lines: [
		textLineOf("Successfully synchronized Printer information", 20, 10, 320, 20),
		textLineOf("Continue to sync filaments", 20, 50, 200, 20),
		textLineOf("Cancel", 260, 50, 60, 20),
	],
}

// A window Studio shows beside the main window, with how it paints, closes and appears.
export type FakeDialog = {
	readonly title: string
	readonly shot: Shot
	// What the window captures as while it is black. The Send dialog's black capture when absent.
	readonly black?: Shot
	// The window captures black until revealWindow was called on it this many times. Infinity never paints.
	readonly flatUntilReveals?: number
	// False ignores Escape, as a dialog without a handler does.
	readonly escapeCloses?: boolean
	// False ignores the window manager's close box.
	readonly closeBoxCloses?: boolean
	// When it opens: at the start, once Stop is pressed on the Device page, or once Studio loaded a file. Default start.
	readonly appearsAfter?: "start" | "stop" | "load"
	// A click on a line of the shot that matches this closes it. A click anywhere else does nothing.
	readonly closesOn?: RegExp
	// Closing it by a click carries out the stop: the Device page's Stop button turns disabled, unless stopTakes is false.
	readonly confirmsStop?: boolean
}

export type ShownDialog = FakeDialog & { readonly windowId: number }

const extraDialogBase = 33000

export type FakeStudio = {
	// The windows Studio shows besides the ones the other fields describe.
	dialogs: ReadonlyArray<FakeDialog>
	// Those on screen now. The layer fills it, and a close takes a window out.
	shown: Array<ShownDialog>
	// False leaves Stop enabled after a confirmation was answered, as when Studio ignored the Yes.
	stopTakes: boolean
	running: boolean
	// The Linux backend: 2x reads, the path chooser, slots read from the screen, and its StudioMissing fix.
	linux: boolean
	// The main window's size, when not the saved Mac window's.
	mainBounds: Option.Option<{ width: number; height: number }>
	// The window ids fitWindow set to the display's size.
	fits: Array<number>
	// On Linux, a click on a slot's painted box opens Materials Setting.
	drawnSlotOpensSetting: boolean
	// What the file panel was given to open: a file name on the Mac, an absolute path on Linux.
	chosen: Array<string>
	// The Mac's screen is locked, so posted clicks never reach Studio.
	screenLocked: boolean
	tree: string
	// The tree the main window shows once its Device tab is clicked.
	deviceTree: string
	mainShot: Shot
	// What a press of each element index opens, if anything.
	dialogOnPress: Map<number, Shot>
	// The tree the main window shows after a press of each element index, as when selecting a slot enables Load.
	treeOnPress: Map<number, string>
	dialog: Option.Option<Shot>
	dialogTitle: string
	// False keeps a dialog open whatever is clicked in it.
	dialogCloses: boolean
	presses: Array<number>
	clicks: Array<{ windowId: number; x: number; y: number }>
	keys: Array<string>
	// The window each key press named, at the same index as keys.
	keyWindows: Array<number | undefined>
	// How many keys had been pressed at each evidence capture, at the same index as evidence.
	keysAtCapture: Array<number>
	studioInstalled: boolean
	slicedPlates: ReadonlyArray<number>
	opened: Array<string>
	// The tree the main window shows once Studio loaded a file: the Preview tab with its print button.
	loadedTree: string
	// Leaves the print button out of the tree and draws it, as Studio 2.9.2 does on Linux, where RapidOCR reads it without its space.
	printButtonDrawn: boolean
	// A dialog Studio raises while it loads the file, if any.
	loadDialog: Option.Option<{ readonly title: string; readonly shot: Shot }>
	// How many window lists show Studio's "Loading..." window before the file is in.
	loadingPolls: number
	loadingShown: number
	// How many window lists after the load show the untitled printer sync toast.
	toastPolls: number
	toastShown: number
	clicksWhileToast: Array<{ windowId: number; x: number; y: number }>
	// On Linux, the plate's states after a load, one main window screenshot at a time. Empty leaves the main window as the other fields draw it.
	plater: ReadonlyArray<PlaterStep>
	// The plate's states once Slice plate is clicked.
	sliceScript: ReadonlyArray<PlaterStep>
	// The window a Slice plate click opens, such as Filament grouping.
	sliceOpens: Option.Option<{ readonly title: string; readonly shot: Shot }>
	// Each main window screenshot of the plate, with the time it was taken.
	platerReads: Array<{ at: number; shows: PlaterState }>
	// The Send print job dialog that Print plate opens, and what pressing its Send button does.
	sendShot: Shot
	sendDialog: Option.Option<Shot>
	onSend: "closes" | "fails" | "preprint"
	preprintShot: Shot
	// False leaves the Send window out of listWindows, as _NET_CLIENT_LIST left it out on Linux on 2026-12-05.
	sendListed: boolean
	// The Send window captures black until revealWindow was called on it this many times. Infinity never paints.
	sendFlatUntilReveals: number
	// namedWindows also answers an unmapped Send window, as Studio keeps one between prints.
	sendHiddenStale: boolean
	// False ignores Escape in the Send dialog, as Studio on Linux does.
	escapeClosesSend: boolean
	// False makes Print plate open no Send dialog at all.
	sendOpens: boolean
	// The window ids revealWindow and closeBox were called with, and the titles namedWindows looked up.
	reveals: Array<number>
	// When each reveal came, at the same index as reveals.
	revealTimes: Array<number>
	closeBoxes: Array<number>
	namedLookups: Array<string>
	// Timings that replace the fake's own, such as a loadWait longer than paintWait.
	timing: Partial<DriverTiming["Service"]>
	// Projects the driver had already opened, which the record starts with.
	recorded: ReadonlyArray<OpenedProject>
	// BambuStudio.conf as the driver reads it, none when it cannot be read.
	studioConfig: Option.Option<string>
	// Studio's user folder.
	presetFiles: Array<FilamentPreset>
	// The presets inside the .bbsflmt the import downloads.
	bundle: ReadonlyArray<FilamentPreset>
	// How Studio saves an imported preset.
	saveAs: (preset: FilamentPreset) => FilamentPreset
	downloadFails: boolean
	menuPresses: Array<string>
	// The Filament presets tab's checkboxes the next time Batch Preset Management opens.
	managerRows: Array<Checkbox>
	manager: Option.Option<{ tab: "printer" | "filament"; rows: Array<Checkbox> }>
	// Checkboxes whose tick a click does not change.
	stuckRows: ReadonlySet<number>
	toggles: Array<number>
	// Leaves the deleted presets' files in place.
	deleteKeepsFiles: boolean
	// Clicks on the delete confirmation that Studio ignores before one takes, as the real one ignored the first.
	confirmIgnores: number
	// Presets whose files Studio also removes on a delete, as a broken Studio might.
	deleteAlsoRemoves: ReadonlyArray<string>
	panel: Option.Option<OpenPanel>
	// Folder names Studio remembers, so the bundle can be put there.
	panelFolders: ReadonlyArray<string>
	placed: Array<string>
	removed: Array<string>
	evidence: Array<string>
	// Fails every cua-driver call with this reason.
	driverFails: Option.Option<string>
	// What checkAccess fails with, as when macOS has not given CuaDriver its grants.
	accessDenied: Option.Option<PermissionMissing>
	// Each slot's filament as Materials Setting shows it, by alias.
	slotFilaments: Map<string, string>
	// The slot whose Materials Setting is open, and the filament its field shows.
	setting: Option.Option<{ slot: string; chosen: string }>
	picker: Option.Option<{
		tab: "manager" | "system"
		brand: string | undefined
		picked: string | undefined
	}>
	// Each button's frames as System Events reports them, by the button's title.
	slotFrames: ReadonlyMap<string, ReadonlyArray<Frame>>
	selectedSlot: string | undefined
	// Slot names pressed, which on the real Device tab re-reads the spool's RFID.
	refreshedSlots: Array<string>
	// False when the pencil sits somewhere other than the driver computes.
	pencilOpens: boolean
	// True when pressing a filled slot's button opens Materials Setting, as it did on the real Device tab.
	pressOpensSetting: boolean
	// Shows Studio's tip that a slot cannot change while printing.
	settingRefuses: boolean
	// Keeps Materials Setting open after Confirm.
	confirmKeepsOpen: boolean
	slotsSent: Array<{ slot: string; filament: string }>
	// The speed level Studio's speed popup starts on, 0 for Silent to 3 for Ludicrous, and each level a click on its bar sent.
	speedStep: number
	speedPopup: boolean
	speedsSent: Array<number>
	// What each temperature field holds, by element index, once typed into.
	fieldText: Map<number, string>
	focusedField: number | undefined
	// The heater row clicked on a page whose tree lists no temperature fields.
	focusedRow: TextLine | undefined
	// The heater rows' words when Enter went to the printer.
	rowsSent: Array<string>
	selectedAll: boolean
	temperaturesSent: Array<{ index: number; value: string }>
	// The line Studio's page shows under a field after Enter, such as its limit warning.
	fieldWarning: Option.Option<string>
	// A dialog Studio opens after Enter in a temperature field.
	enterDialog: Option.Option<Shot>
	// Types the next text twice, as a field that kept its old value would show it.
	typingDoubles: boolean
	// What the Skip Objects dialog lists when it opens, in identify_id order, and whether the printer already skipped each.
	skipRows: ReadonlyArray<{ readonly name: string; readonly skipped: boolean }>
	// How the dialog's download of the plate's files from the printer ends.
	skipLoads: "listed" | "failed" | "never" | "unrecognised"
	// What a press of Parts Skip opens.
	partsSkipOpens: "dialog" | "nothing" | "other"
	// What a press of the dialog's Skip button opens.
	skipOpens: "confirmation" | "other"
	// The other window stays open after Escape.
	otherIgnoresEscape: boolean
	skip: Option.Option<{
		page: "loading" | "failed" | "listed" | "unrecognised"
		rows: Array<{ name: string; skipped: boolean; ticked: boolean }>
		confirming: boolean
	}>
	// Rows whose tick box a press does not change.
	stuckSkipRows: ReadonlySet<number>
	// The rows Studio sent to the printer, by their place in the list.
	skippedSent: Array<number>
	// cua-driver calls that never answer, as a hung cua-driver process would.
	hangs: Set<"findApp" | "press">
}

export const makeFakeStudio = (overrides: Partial<FakeStudio> = {}): FakeStudio => ({
	dialogs: [],
	shown: [],
	stopTakes: true,
	running: true,
	linux: false,
	mainBounds: Option.none(),
	fits: [],
	drawnSlotOpensSetting: false,
	chosen: [],
	screenLocked: false,
	tree: devicePrintingTree,
	deviceTree: devicePrintingTree,
	mainShot: cameraStoppedShot,
	dialogOnPress: new Map(),
	treeOnPress: new Map(),
	dialog: Option.none(),
	dialogTitle: infoDialogTitle,
	dialogCloses: true,
	presses: [],
	clicks: [],
	keys: [],
	keyWindows: [],
	keysAtCapture: [],
	studioInstalled: true,
	slicedPlates: [1],
	opened: [],
	loadedTree: prepareTabTree,
	printButtonDrawn: false,
	loadDialog: Option.none(),
	loadingPolls: 0,
	loadingShown: 0,
	toastPolls: 0,
	toastShown: 0,
	clicksWhileToast: [],
	plater: [],
	sliceScript: [],
	sliceOpens: Option.none(),
	platerReads: [],
	sendShot: sendReadyShot,
	sendDialog: Option.none(),
	onSend: "closes",
	preprintShot: preprintCheckShot,
	sendListed: true,
	sendFlatUntilReveals: 0,
	sendHiddenStale: false,
	escapeClosesSend: true,
	sendOpens: true,
	reveals: [],
	revealTimes: [],
	closeBoxes: [],
	namedLookups: [],
	timing: {},
	recorded: [],
	studioConfig: Option.some('{\n\t"app": {\n\t\t"save_project_choise": ""\n\t}\n}\n'),
	presetFiles: heldPresetsOf(checkboxesOf(managerFilamentTree)),
	bundle: [],
	saveAs: (preset) => preset,
	downloadFails: false,
	menuPresses: [],
	managerRows: checkboxesOf(managerFilamentTree),
	manager: Option.none(),
	stuckRows: new Set(),
	toggles: [],
	deleteKeepsFiles: false,
	deleteAlsoRemoves: [],
	confirmIgnores: 0,
	panel: Option.none(),
	panelFolders: ["prints"],
	placed: [],
	removed: [],
	evidence: [],
	driverFails: Option.none(),
	accessDenied: Option.none(),
	slotFilaments: new Map([["A2", "GENESIS PLA+ 白"]]),
	setting: Option.none(),
	picker: Option.none(),
	slotFrames: realSlotFrames,
	selectedSlot: undefined,
	refreshedSlots: [],
	pencilOpens: true,
	pressOpensSetting: true,
	settingRefuses: false,
	confirmKeepsOpen: false,
	slotsSent: [],
	speedStep: 1,
	speedPopup: false,
	speedsSent: [],
	fieldText: new Map(),
	focusedField: undefined,
	focusedRow: undefined,
	rowsSent: [],
	selectedAll: false,
	temperaturesSent: [],
	fieldWarning: Option.none(),
	enterDialog: Option.none(),
	typingDoubles: false,
	skipRows: [
		{ name: "hook.stl", skipped: false },
		{ name: "hook.stl", skipped: false },
		{ name: "hook.stl", skipped: false },
		{ name: "hook.stl", skipped: false },
	],
	skipLoads: "listed",
	partsSkipOpens: "dialog",
	skipOpens: "confirmation",
	otherIgnoresEscape: false,
	skip: Option.none(),
	stuckSkipRows: new Set(),
	skippedSent: [],
	hangs: new Set(),
	...overrides,
})

const emptyShot: Shot = { png: new Uint8Array(1), width: 10, height: 10, lines: [] }

const dialogWindow = (title: string): StudioWindow => ({
	window_id: dialogWindowId,
	title,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 869, height: 199 },
})

const showsPrintButton = (tree: string) => tree.includes('"Print plate"')

const loadingWindow: StudioWindow = {
	window_id: loadingWindowId,
	title: "Loading...",
	layer: 0,
	is_on_screen: true,
	bounds: { width: 300, height: 100 },
}

const toastWindow: StudioWindow = {
	window_id: toastWindowId,
	title: "",
	layer: 0,
	is_on_screen: true,
	bounds: { width: 360, height: 90 },
}

// Stands in for cua-driver and Vision with saved trees and screenshots, and records every press and click.
const managerWindow: StudioWindow = {
	window_id: managerWindowId,
	title: managerTitle,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 788, height: 567 },
}

const settingWindow: StudioWindow = {
	window_id: settingWindowId,
	title: settingTitle,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 350, height: 250 },
}

const pickerWindow: StudioWindow = {
	window_id: pickerWindowId,
	title: selectTitle,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 350, height: 250 },
}

const speedWindow: StudioWindow = {
	window_id: speedWindowId,
	title: "",
	layer: 101,
	is_on_screen: true,
	bounds: { width: speedPopupSize.width / 2, height: speedPopupSize.height / 2 },
}

const speedNames = ["Silent", "Standard", "Sport", "Ludicrous"]

// Studio's StepCtrl spreads the levels evenly and draws each name 20 pixels below the bar's middle.
const speedItemWidth = speedPopupSize.width / speedNames.length
const speedCircleX = (step: number) => speedItemWidth / 2 + speedItemWidth * step

const skipWindow: StudioWindow = {
	window_id: skipWindowId,
	title: "Skip Objects",
	layer: 0,
	is_on_screen: true,
	bounds: { width: 900, height: 600 },
}

const skipConfirmWindow: StudioWindow = {
	window_id: skipConfirmWindowId,
	title: "Skip Objects",
	layer: 0,
	is_on_screen: true,
	bounds: { width: 400, height: 200 },
}

// The Skip Objects dialog as PartSkipDialog.cpp builds it: zoom buttons, Select All, one tick box and name per object, the selected count and Skip. Its accessibility tree is guessed from the source and UNVERIFIED.
const firstSkipRow = 6

const skipDialogTree = (skip: {
	page: string
	rows: ReadonlyArray<{ name: string; skipped: boolean; ticked: boolean }>
}) => {
	const head = [
		'- AXApplication "Bambu Studio"',
		'  - [0] AXWindow "Skip Objects" actions=[AXRaise]',
	]

	if (skip.page === "loading") return [...head, '    - AXStaticText = "Loading ..."'].join("\n")

	if (skip.page === "unrecognised")
		return [...head, '    - AXStaticText = "Something new"'].join("\n")

	if (skip.page === "failed")
		return [
			...head,
			'    - AXStaticText = "Load skipping objects information failed. Please try again."',
			'    - [1] AXButton "Retry"',
		].join("\n")

	const open = skip.rows.filter((row) => !row.skipped)

	return [
		...head,
		'    - [1] AXButton help="Zoom Out"',
		'    - [2] AXButton help="Zoom In"',
		'    - [3] AXButton help="Drag"',
		'    - [4] AXButton "100 %"',
		"    - [5] AXCheckBox",
		'    - AXStaticText = "Select All"',
		"    - AXScrollArea",
		...skip.rows.flatMap((row, index) => [
			`      - [${firstSkipRow + index}] AXCheckBox${row.skipped ? " DISABLED" : ""}`,
			`      - AXStaticText = "${row.name}"`,
		]),
		`    - AXStaticText = "${open.filter((row) => row.ticked).length}"`,
		`    - AXStaticText = "/${open.length} Selected"`,
		`    - [${firstSkipRow + skip.rows.length}] AXButton "Skip"`,
	].join("\n")
}

const skipConfirmTree = (rows: ReadonlyArray<{ skipped: boolean; ticked: boolean }>) => {
	const open = rows.filter((row) => !row.skipped)
	const ticked = open.filter((row) => row.ticked).length
	const [message, tip] =
		ticked === open.length
			? ["Skipping all objects.", "The printing job will be stopped. Continue?"]
			: [`Skipping ${ticked} objects.`, "This action cannot be undone. Continue?"]

	return [
		'- AXApplication "Bambu Studio"',
		'  - [0] AXWindow "Skip Objects" actions=[AXRaise]',
		`    - AXStaticText = "${message}"`,
		`    - AXStaticText = "${tip}"`,
		'    - [1] AXButton "Continue"',
	].join("\n")
}

const otherShot: Shot = {
	png: new Uint8Array(PNG.sync.write(new PNG({ width: 420, height: 200 }))),
	width: 420,
	height: 200,
	lines: [textLineOf("Print Options", 20, 20, 120, 20)],
}

const otherTree = [
	'- AXApplication "Bambu Studio"',
	'  - [0] AXWindow "Print Options"',
	'    - AXStaticText = "Print Options"',
].join("\n")

const panelWindow: StudioWindow = {
	window_id: panelWindowId,
	title: "Open",
	layer: 8,
	is_on_screen: true,
	bounds: { width: 880, height: 448 },
}

// Whether a click in cua-driver's click space lands on the centre of the line of that text.
const hits = (shot: Shot, text: string | RegExp, x: number, y: number) =>
	shot.lines.some((line) => {
		if (typeof text === "string" ? line.text !== text : !text.test(line.text)) return false

		const point = clickPoint(line)

		return point.x === x && point.y === y
	})

export const drawnPrintPlate: TextLine = {
	text: "Printplate",
	x: 2400,
	y: 140,
	width: 180,
	height: 40,
}

const drawnPrintShots = new WeakMap<Shot, Shot>()

// The main window's screenshot with the drawn print button on it, one per screenshot so the fake reader finds its lines.
const withDrawnPrintButton = (shot: Shot): Shot => {
	const known = drawnPrintShots.get(shot)

	if (known !== undefined) return known

	const drawnShot = {
		...shot,
		png: new Uint8Array([...shot.png, 1]),
		lines: [...shot.lines, drawnPrintPlate],
	}

	drawnPrintShots.set(shot, drawnShot)

	return drawnShot
}

// The opened project record kept in memory, one per layer build.
const makeOpenedProjectsMemory = (initial: ReadonlyArray<OpenedProject>) => {
	let records = initial

	return OpenedProjects.of({
		record: (opened) =>
			Effect.sync(() => {
				records = [opened, ...records.filter((each) => each.project !== opened.project)].slice(0, 2)
			}),
		current: Effect.sync(() => Option.fromNullishOr(records[0])),
		all: Effect.sync(() => records),
		clear: Effect.sync(() => {
			records = []
		}),
		syncTitle: (mainTitle) =>
			Effect.sync(() => {
				records = records.filter((each) => showsRecordedProject(mainTitle, each))
			}),
	})
}

export const fakeStudioLayer = (studio: FakeStudio) => {
	const OpenedProjectsMemory = Layer.succeed(
		OpenedProjects,
		makeOpenedProjectsMemory(studio.recorded),
	)

	let platerSteps: Array<PlaterStep & { startedAt?: number }> = studio.plater.map((step) => ({
		...step,
	}))
	let platerState: PlaterState = platerSteps[0]?.shows ?? "sliced"
	let loadingLeft = 0
	let toastLeft = 0
	let toastOnScreen = false
	let stopPressed = false
	let nextDialogId = extraDialogBase

	const spawnDialogs = (moment: "start" | "stop" | "load") => {
		for (const dialog of studio.dialogs)
			if ((dialog.appearsAfter ?? "start") === moment)
				studio.shown.push({ ...dialog, windowId: nextDialogId++ })
	}
	const disableStop = () => {
		const stopButton = '[2] AXButton help="Stop"'
		const disabled = (tree: string) =>
			tree.includes(`${stopButton} DISABLED`)
				? tree
				: tree.replace(stopButton, `${stopButton} DISABLED`)

		studio.tree = disabled(studio.tree)
		studio.deviceTree = disabled(studio.deviceTree)
	}
	// Studio takes the stop once its confirmation is answered.
	const stopAnswered = () => {
		if (stopPressed && studio.stopTakes) disableStop()
	}
	const closeShown = (windowId: number) => {
		studio.shown = studio.shown.filter((dialog) => dialog.windowId !== windowId)
	}
	const shownFlat = (dialog: ShownDialog) =>
		studio.reveals.filter((id) => id === dialog.windowId).length < (dialog.flatUntilReveals ?? 0)
	const clickShown = (dialog: ShownDialog, x: number, y: number) => {
		if (shownFlat(dialog) || dialog.closesOn === undefined) return

		if (!hits(dialog.shot, dialog.closesOn, x, y)) return

		closeShown(dialog.windowId)

		if (dialog.confirmsStop) stopAnswered()
	}

	spawnDialogs("start")

	const platerActive = () => studio.plater.length > 0 && showsPrintButton(studio.tree)

	// One main window screenshot of the plate: it shows the current step, which then counts down.
	const readPlater = () => {
		const step = platerSteps[0]

		if (step === undefined) return

		const now = Date.now()

		platerState = step.shows
		studio.platerReads.push({ at: now, shows: step.shows })

		if (step.forMs !== undefined) {
			const startedAt = step.startedAt ?? now

			platerSteps[0] = { ...step, startedAt }

			if (now - startedAt >= step.forMs && platerSteps.length > 1)
				platerSteps = platerSteps.slice(1)

			return
		}

		if (step.reads === undefined) return

		platerSteps[0] = { ...step, reads: step.reads - 1 }

		if (step.reads - 1 <= 0 && platerSteps.length > 1) platerSteps = platerSteps.slice(1)
	}

	const finishLoad = () => {
		studio.tree = studio.loadedTree
		toastLeft = studio.toastPolls
		spawnDialogs("load")

		if (Option.isSome(studio.loadDialog)) {
			studio.dialog = Option.some(studio.loadDialog.value.shot)
			studio.dialogTitle = studio.loadDialog.value.title
		}
	}

	// Adds the Loading window while the file loads and the sync toast after it, one window list at a time.
	const withLoadAndToast = (windows: Array<StudioWindow>): Array<StudioWindow> => {
		const showLoading = loadingLeft > 0
		const showToast = !showLoading && toastLeft > 0

		toastOnScreen = showToast

		if (showToast) {
			toastLeft--
			studio.toastShown++
		}

		if (showLoading) {
			loadingLeft--
			studio.loadingShown++

			if (loadingLeft === 0) finishLoad()
		}

		return [
			...windows,
			...(showLoading ? [loadingWindow] : []),
			...(showToast ? [toastWindow] : []),
		]
	}

	const sendFlat = () =>
		Option.isSome(studio.sendDialog) &&
		studio.reveals.filter((id) => id === sendWindowId).length < studio.sendFlatUntilReveals
	const openSend = () => {
		if (studio.sendOpens) studio.sendDialog = Option.some(studio.sendShot)
	}
	const sendBounds = savedWindows.find((window) => window.window_id === sendWindowId)?.bounds ?? {
		width: 700,
		height: 692,
	}
	const mainShot = () =>
		platerActive()
			? platerShot(platerState)
			: studio.printButtonDrawn && showsPrintButton(studio.tree)
				? withDrawnPrintButton(studio.mainShot)
				: studio.mainShot
	const managerShot = () =>
		Option.match(studio.manager, {
			onNone: () => emptyShot,
			onSome: ({ tab }) => (tab === "filament" ? managerFilamentShot : managerPrinterShot),
		})
	const shotFor = (windowId: number) => {
		const extra = studio.shown.find((dialog) => dialog.windowId === windowId)

		if (extra !== undefined) return shownFlat(extra) ? (extra.black ?? sendBlackShot) : extra.shot

		if (windowId === dialogWindowId) return Option.getOrElse(studio.dialog, () => studio.mainShot)

		if (windowId === managerWindowId) return managerShot()

		if (windowId === settingWindowId) return settingShot()

		if (windowId === pickerWindowId) return pickerShot()

		if (windowId === sendWindowId)
			return sendFlat() ? sendBlackShot : Option.getOrElse(studio.sendDialog, () => emptyShot)

		if (windowId === speedWindowId) return speedShot()

		if (windowId === loadingWindowId) return loadingShot

		if (windowId === toastWindowId) return toastShot

		return mainShot()
	}
	const shots = () => [
		mainShot(),
		loadingShot,
		toastShot,
		managerShot(),
		...drawn,
		...Option.toArray(studio.dialog),
		...Option.toArray(studio.sendDialog),
		...studio.shown.map((dialog) => dialog.shot),
		...studio.dialogs.flatMap((dialog) => [
			dialog.shot,
			...Option.toArray(Option.fromNullishOr(dialog.black)),
		]),
	]

	const showDialog = (title: string, shot: Shot) => {
		studio.dialog = Option.some(shot)
		studio.dialogTitle = title
	}

	const closeDialog = () => {
		studio.dialog = Option.none()
		studio.dialogTitle = infoDialogTitle
	}

	const importBundle = () => {
		const names = new Set(studio.bundle.map((preset) => preset.name))

		studio.presetFiles = [
			...studio.presetFiles.filter((preset) => !names.has(preset.name)),
			...studio.bundle.map(studio.saveAs),
		]
		showDialog("Import result", importResultShot)
	}

	const deleteTicked = () => {
		const rows = Option.match(studio.manager, { onNone: () => [], onSome: ({ rows }) => rows })
		const ticked = new Set(
			rows.filter((row) => row.ticked && isPresetRow(row)).map((row) => row.label),
		)

		if (!studio.deleteKeepsFiles)
			studio.presetFiles = studio.presetFiles.filter(
				(preset) => !ticked.has(preset.name) && !studio.deleteAlsoRemoves.includes(preset.name),
			)

		studio.manager = Option.map(studio.manager, (manager) => ({
			...manager,
			rows: manager.rows.filter((row) => !ticked.has(row.label)),
		}))
	}

	const drawn: Array<Shot> = []

	const mainBounds = () =>
		savedWindows.find((window) => window.window_id === mainWindowId)?.bounds ?? {
			width: 0,
			height: 0,
		}

	const draw = (lines: ReadonlyArray<TextLine>) => {
		const shot = drawnShot(lines)

		drawn.push(shot)

		return shot
	}

	const drawSized = (lines: ReadonlyArray<TextLine>, size: { width: number; height: number }) => {
		const shot = { ...drawnShot(lines), ...size }

		drawn.push(shot)

		return shot
	}

	const speedShot = () =>
		drawSized(
			speedNames.map((name, step) =>
				textLine(name, speedCircleX(step) - 40, speedPopupSize.height / 2 + 20, 80),
			),
			speedPopupSize,
		)

	const clickPopups = (windowId: number, x: number, y: number) => {
		if (windowId === speedWindowId && studio.speedPopup) {
			const band = Math.abs(y - speedPopupSize.height / 2) <= 30

			if (!band) return true

			const next = x < speedCircleX(studio.speedStep) ? studio.speedStep - 1 : studio.speedStep + 1

			if (next >= 0 && next < speedNames.length) {
				studio.speedStep = next
				studio.speedsSent.push(next)
			}

			return true
		}

		return false
	}

	// Studio's speed button and heater fields as the screenshot shows them, for a page whose tree does not list them.
	const clickDrawnControls = (x: number, y: number) => {
		if (/AXButton "\d{1,3}%"/u.test(studio.tree)) return false

		if (hits(studio.mainShot, /^\d{1,3}\s?%$/u, x, y)) {
			studio.speedPopup = true

			return true
		}

		const row = studio.mainShot.lines.find(
			(line) =>
				heaterTarget.test(line.text) &&
				x >= line.x &&
				x <= line.x + line.width &&
				y >= line.y &&
				y <= line.y + line.height,
		)

		if (row === undefined) return false

		studio.focusedRow = row

		return true
	}

	const typeInRow = (row: TextLine, text: string) => {
		const typed = studio.typingDoubles ? `${text}${text}` : text
		const retyped = { ...row, text: row.text.replace(heaterTarget, `$1${typed.slice(0, 3)}`) }

		studio.focusedRow = retyped
		studio.mainShot = {
			...studio.mainShot,
			png: new Uint8Array([...studio.mainShot.png, 0]),
			lines: studio.mainShot.lines.map((line) => (line === row ? retyped : line)),
		}
	}

	const temperatureTree = () => {
		const typed = [...studio.fieldText].reduce(
			(tree, [index, text]) =>
				tree.replace(
					new RegExp(`(\\[${index}\\] AXTextField "Set Temperature" = ")[^"]*(")`, "u"),
					`$1${text}$2`,
				),
			studio.tree,
		)

		return Option.match(studio.fieldWarning, {
			onNone: () => typed,
			onSome: (warning) =>
				studio.temperaturesSent.length === 0
					? typed
					: `${typed}\n    - AXStaticText = "${warning}"`,
		})
	}

	const temperatureFields = new Set([
		deviceIndex.leftNozzle,
		deviceIndex.rightNozzle,
		deviceIndex.bed,
		deviceIndex.chamber,
	])

	const fieldValue = (index: number) =>
		studio.fieldText.get(index) ??
		new RegExp(`\\[${index}\\] AXTextField "Set Temperature" = "([^"]*)"`, "u").exec(
			studio.tree,
		)?.[1] ??
		""

	const settingShot = () =>
		Option.match(studio.setting, {
			onNone: () => emptyShot,
			onSome: ({ chosen }) =>
				draw([
					textLine(settingTitle, 20, 10, 300),
					textLine("Filament", 40, 100, 100),
					textLine(garbled(chosen), 200, 100, 300),
					...(studio.settingRefuses
						? [
								textLine(
									"Tip: Setting AMS slot information while printing is not supported",
									40,
									300,
									600,
								),
							]
						: [textLine("Confirm", 400, 420, 100), textLine("Close", 540, 420, 80)]),
				]),
		})

	const pickerRows = () =>
		Option.match(studio.picker, {
			onNone: () => [],
			onSome: ({ brand }) =>
				brand === undefined
					? []
					: studio.presetFiles
							.filter((preset) => [preset.settings.filament_vendor].flat()[0] === brand)
							.map((preset) => preset.name.replace(/\s*@.*$/u, "")),
		})

	const pickerShot = () =>
		Option.match(studio.picker, {
			onNone: () => emptyShot,
			onSome: ({ tab }) =>
				draw([
					textLine(selectTitle, 20, 10, 200),
					textLine("Filament Manager", 20, 50, 150),
					textLine("System presets", 200, 50, 150),
					...(tab === "system"
						? [
								...[
									...new Set(
										studio.presetFiles.map((preset) =>
											String([preset.settings.filament_vendor].flat()[0]),
										),
									),
								].map((brand, index) => textLine(brand, 20, 100 + index * 40, 120)),
								...pickerRows().map((alias, index) =>
									textLine(garbled(alias), 200, 100 + index * 40, 400),
								),
							]
						: []),
					textLine("Confirm", 400, 440, 100),
					textLine("Close", 540, 440, 80),
				]),
		})

	const hitLine = (shot: Shot, x: number, y: number) =>
		shot.lines.find((line) => {
			const point = clickPoint(line)

			return point.x === x && point.y === y
		})

	const pressSlot = (index: number) => {
		const elements = parseAxTree(studio.tree)
		const pressed = elements.find((element) => Option.contains(element.index, index))

		for (const slot of slotNames) {
			const button = findSlotButton(elements, slot)

			if (Option.exists(button, (found) => found.index === index)) {
				studio.selectedSlot = slot

				if (studio.pressOpensSetting && Option.exists(button, (found) => found.title !== slot))
					studio.setting = Option.some({ slot, chosen: studio.slotFilaments.get(slot) ?? "" })
			} else if (pressed !== undefined && Option.contains(pressed.title, slot))
				studio.refreshedSlots.push(slot)
		}
	}

	const clickSlots = (windowId: number, x: number, y: number) => {
		if (windowId === mainWindowId && studio.linux) {
			const box = [...findSlotsOnScreen(studio.mainShot.lines)].find(
				([, slot]) => slot.at.x === x && slot.at.y === y,
			)

			if (box === undefined) {
				const pencil = [...findSlotsOnScreen(studio.mainShot.lines)].find(([, slot]) =>
					Option.exists(slot.pencil, (point) => point.x === x && point.y === y),
				)

				if (pencil === undefined) return false

				if (studio.pencilOpens && studio.selectedSlot === pencil[0])
					studio.setting = Option.some({
						slot: pencil[0],
						chosen: studio.slotFilaments.get(pencil[0]) ?? "",
					})

				return true
			}

			studio.selectedSlot = box[0]

			if (studio.drawnSlotOpensSetting)
				studio.setting = Option.some({
					slot: box[0],
					chosen: studio.slotFilaments.get(box[0]) ?? "",
				})

			return true
		}

		if (windowId === mainWindowId) {
			for (const [title, frames] of studio.slotFrames) {
				const slot = title.split(" ")[0] ?? title
				const pencil = Option.fromNullishOr(frames.at(-1)).pipe(
					Option.flatMap((frame) => pencilPoint(frame, studio.mainShot, mainBounds().width)),
				)
				const hit = Option.exists(pencil, (point) => point.x === x && point.y === y)

				if (hit && studio.pencilOpens && studio.selectedSlot === slot)
					studio.setting = Option.some({ slot, chosen: studio.slotFilaments.get(slot) ?? "" })

				if (hit) return true
			}

			return false
		}

		if (windowId === settingWindowId && Option.isSome(studio.setting)) {
			const text = hitLine(settingShot(), x, y)?.text
			const setting = studio.setting.value

			if (text === "Close") studio.setting = Option.none()

			if (text === "Confirm" && !studio.confirmKeepsOpen) {
				studio.slotsSent.push({ slot: setting.slot, filament: setting.chosen })
				studio.setting = Option.none()
			}

			if (text === garbled(setting.chosen))
				studio.picker = Option.some({ tab: "manager", brand: undefined, picked: undefined })

			return true
		}

		if (windowId === pickerWindowId && Option.isSome(studio.picker)) {
			const picker = studio.picker.value
			const text = hitLine(pickerShot(), x, y)?.text

			if (text === "System presets") studio.picker = Option.some({ ...picker, tab: "system" })
			else if (text === "Close") studio.picker = Option.none()
			else if (text === "Confirm") {
				if (picker.picked !== undefined)
					studio.setting = Option.map(studio.setting, (setting) => ({
						...setting,
						chosen: picker.picked ?? setting.chosen,
					}))

				studio.picker = Option.none()
			} else if (text !== undefined) {
				const rowY = hitLine(pickerShot(), x, y)?.y
				const row = pickerRows().find((_alias, index) => 100 + index * 40 === rowY && x > 200)

				studio.picker = Option.some(
					row === undefined ? { ...picker, brand: text } : { ...picker, picked: row },
				)
			}

			return true
		}

		return false
	}

	// The preset windows' drawn buttons. Answers whether the click was one of them.
	const clickPresetWindows = (windowId: number, x: number, y: number) => {
		if (windowId === managerWindowId) {
			if (hits(managerPrinterShot, /^Filament presets/u, x, y))
				studio.manager = Option.map(studio.manager, (manager) => ({ ...manager, tab: "filament" }))

			if (hits(managerFilamentShot, "Delete", x, y))
				showDialog("Bambu Studio - Delete", deleteConfirmShot)

			return true
		}

		if (windowId !== dialogWindowId) return false

		switch (studio.dialogTitle) {
			case "Bambu Studio - Delete":
				if (studio.confirmIgnores > 0) {
					studio.confirmIgnores -= 1

					return true
				}

				if (hits(deleteConfirmShot, "Delete", x, y)) deleteTicked()

				closeDialog()

				return true
			case "Overwrite config":
				if (hits(overwriteShot, "Yes to All", x, y)) importBundle()
				else closeDialog()

				return true
			case "Import result":
				if (hits(importResultShot, "OK", x, y)) closeDialog()

				return true
			default:
				return false
		}
	}

	const failing = <A>(effect: Effect.Effect<A>): Effect.Effect<A, DriverError> =>
		Option.match(studio.driverFails, {
			onNone: () => effect,
			onSome: (reason) => Effect.fail(new DriverError({ reason })),
		})

	const clickSendDialog = (x: number, y: number) => {
		const send = studio.sendDialog.pipe(
			Option.flatMap((shot) =>
				Option.fromNullishOr(shot.lines.find((line) => line.text === "Send")),
			),
		)
		const hit = Option.exists(
			send,
			(line) => x === line.x + line.width / 2 && y === line.y + line.height / 2,
		)

		if (!hit) return

		switch (studio.onSend) {
			case "closes":
				studio.sendDialog = Option.none()
				return
			case "fails":
				studio.sendDialog = Option.some(sendFailedLines(studio.sendShot))
				return
			case "preprint":
				studio.dialog = Option.some(studio.preprintShot)
				studio.dialogTitle = "Pre-print check"
				return
		}
	}

	const openOtherWindow = () => {
		studio.shown = [
			...studio.shown,
			{
				windowId: otherWindowId,
				title: "Print Options",
				shot: otherShot,
				escapeCloses: !studio.otherIgnoresEscape,
			},
		]
	}

	const openSkipDialog = () => {
		const page = studio.skipLoads === "never" ? "loading" : studio.skipLoads

		studio.skip = Option.some({
			page,
			rows: studio.skipRows.map((row) => ({ ...row, ticked: row.skipped })),
			confirming: false,
		})
	}

	const pressSkipDialog = (windowId: number, index: number) => {
		if (Option.isNone(studio.skip)) return

		const skip = studio.skip.value

		if (windowId === skipConfirmWindowId) {
			if (index !== 1) return

			skip.rows.forEach((row, position) => {
				if (row.ticked && !row.skipped) studio.skippedSent.push(position)
			})
			studio.skip = Option.none()

			return
		}

		if (index === firstSkipRow + skip.rows.length) {
			if (studio.skipOpens === "other") openOtherWindow()
			else skip.confirming = skip.rows.some((row) => row.ticked && !row.skipped)

			return
		}

		const position = index - firstSkipRow
		const row = skip.rows[position]

		if (row === undefined || row.skipped || studio.stuckSkipRows.has(position)) return

		row.ticked = !row.ticked
	}

	const clickPlater = (x: number, y: number) => {
		const slice = clickPoint(platerSliceLine)
		const print = clickPoint(platerPrintLine)

		if (x === slice.x && y === slice.y && platerState !== "unknown") {
			if (studio.sliceScript.length > 0)
				platerSteps = studio.sliceScript.map((step) => ({ ...step }))

			if (Option.isSome(studio.sliceOpens))
				showDialog(studio.sliceOpens.value.title, studio.sliceOpens.value.shot)

			return true
		}

		if (x === print.x && y === print.y) {
			if (platerState === "sliced" || platerState === "sliced-slice-all") openSend()

			return true
		}

		return false
	}

	const driver = CuaDriver.of({
		checkAccess: Effect.suspend(() =>
			Option.match(studio.accessDenied, {
				onNone: () => Effect.void,
				onSome: (denied) => Effect.fail(denied),
			}),
		),
		findRunningApp: () =>
			studio.hangs.has("findApp")
				? Effect.never
				: Effect.sync(() => (studio.running ? Option.some(studioPid) : Option.none())),
		listWindows: () =>
			Effect.sync(() =>
				withLoadAndToast([
					...savedWindows
						.filter((window) => studio.sendListed || window.window_id !== sendWindowId)
						.map((window) =>
							window.window_id === sendWindowId
								? { ...window, is_on_screen: Option.isSome(studio.sendDialog) }
								: window.window_id === mainWindowId
									? Option.match(studio.mainBounds, {
											onNone: () => window,
											onSome: (bounds) => ({ ...window, bounds: { ...window.bounds, ...bounds } }),
										})
									: window,
						),
					...Option.toArray(Option.as(studio.dialog, dialogWindow(studio.dialogTitle))),
					...studio.shown.map(
						(dialog): StudioWindow => ({
							window_id: dialog.windowId,
							title: dialog.title,
							layer: 0,
							is_on_screen: true,
							bounds: { width: dialog.shot.width, height: dialog.shot.height },
						}),
					),
					...Option.toArray(Option.as(studio.manager, managerWindow)),
					...Option.toArray(Option.as(studio.panel, panelWindow)),
					...Option.toArray(Option.as(studio.setting, settingWindow)),
					...Option.toArray(Option.as(studio.picker, pickerWindow)),
					...(studio.speedPopup ? [speedWindow] : []),
					...Option.toArray(Option.as(studio.skip, skipWindow)),
					...Option.toArray(
						Option.as(
							Option.filter(studio.skip, (skip) => skip.confirming),
							skipConfirmWindow,
						),
					),
				]),
			),
		windowTree: (_pid, windowId) =>
			failing(
				Effect.sync(() => {
					if (windowId === settingWindowId)
						return Option.match(studio.setting, {
							onNone: () => "",
							onSome: ({ chosen }) =>
								`- AXApplication "Bambu Studio"\n  - [0] AXWindow "${settingTitle}"\n    - AXStaticText = "Filament"\n    - AXStaticText = "${chosen}"`,
						})

					if (windowId === pickerWindowId)
						return `- AXApplication "Bambu Studio"\n  - [0] AXWindow "${selectTitle}"`

					if (windowId === skipWindowId)
						return Option.match(studio.skip, { onNone: () => "", onSome: skipDialogTree })

					if (windowId === skipConfirmWindowId)
						return Option.match(studio.skip, {
							onNone: () => "",
							onSome: ({ rows }) => skipConfirmTree(rows),
						})

					if (windowId === otherWindowId) return otherTree

					return temperatureTree()
				}),
			),
		screenshot: (windowId) =>
			Effect.sync(() => {
				if (windowId === mainWindowId && platerActive()) readPlater()

				return shotFor(windowId)
			}),
		pressElement: (_pid, windowId, index) =>
			studio.hangs.has("press")
				? Effect.never
				: Effect.sync(() => {
						studio.presses.push(index)

						if (windowId === skipWindowId || windowId === skipConfirmWindowId) {
							pressSkipDialog(windowId, index)

							return
						}

						if (studio.tree === studio.deviceTree && index === deviceIndex.speed) {
							studio.speedPopup = true

							return
						}

						if (studio.tree === studio.deviceTree && temperatureFields.has(index)) {
							studio.focusedField = index
							studio.selectedAll = false

							return
						}

						if (studio.tree.includes('"Parts Skip"') && index === skipButtonIndex) {
							if (studio.partsSkipOpens === "dialog") openSkipDialog()

							if (studio.partsSkipOpens === "other") openOtherWindow()

							return
						}

						if (showsPrintButton(studio.tree) && index === 2) {
							openSend()

							return
						}

						if (index === 2 && /\[2\] AXButton help="Stop"(?! DISABLED)/u.test(studio.tree)) {
							stopPressed = true
							spawnDialogs("stop")
						}

						pressSlot(index)
						studio.tree = studio.treeOnPress.get(index) ?? studio.tree
						studio.dialog = Option.fromNullishOr(studio.dialogOnPress.get(index))
					}),
		clickAt: (_pid, windowId, x, y) =>
			Effect.sync(() => {
				studio.clicks.push({ windowId, x, y })

				if (toastOnScreen) studio.clicksWhileToast.push({ windowId, x, y })

				const extra = studio.shown.find((dialog) => dialog.windowId === windowId)

				if (extra !== undefined) {
					clickShown(extra, x, y)

					return
				}

				if (clickPopups(windowId, x, y)) return

				if (windowId === mainWindowId && platerActive() && clickPlater(x, y)) return

				if (
					windowId === mainWindowId &&
					studio.printButtonDrawn &&
					showsPrintButton(studio.tree) &&
					hits({ ...studio.mainShot, lines: [drawnPrintPlate] }, /^printplate$/iu, x, y)
				) {
					openSend()

					return
				}

				if (windowId === mainWindowId && clickDrawnControls(x, y)) return

				if (clickPresetWindows(windowId, x, y)) return

				if (clickSlots(windowId, x, y)) return

				if (windowId === mainWindowId && studio.tree !== studio.deviceTree)
					studio.tree = studio.deviceTree
				else if (windowId === mainWindowId && studio.mainShot === cameraPlayingShot)
					studio.mainShot = cameraStoppedShot

				if (windowId === dialogWindowId && studio.dialogCloses) {
					studio.dialog = Option.none()
					studio.dialogTitle = infoDialogTitle
					stopAnswered()
				}

				if (windowId === sendWindowId) clickSendDialog(x, y)
			}),
		pressKey: (_pid, key, windowId) =>
			Effect.sync(() => {
				studio.keys.push(key)
				studio.keyWindows.push(windowId)

				if (key === "escape") {
					const extra = studio.shown.find((dialog) => dialog.windowId === windowId)

					if (extra !== undefined && extra.escapeCloses !== false) closeShown(extra.windowId)

					if (studio.escapeClosesSend) studio.sendDialog = Option.none()
					studio.setting = Option.none()
					studio.speedPopup = false

					// Only a key that names a skip window reaches it. The confirmation is modal over the dialog.
					if (windowId === skipConfirmWindowId && Option.isSome(studio.skip))
						studio.skip.value.confirming = false

					if (windowId === skipWindowId && Option.exists(studio.skip, (skip) => !skip.confirming))
						studio.skip = Option.none()
				}

				const field = studio.focusedField

				if (key === "delete" && field !== undefined && studio.selectedAll) {
					studio.fieldText.set(field, "")
					studio.selectedAll = false
				}

				if (key === "return" && studio.focusedRow !== undefined)
					studio.rowsSent.push(studio.focusedRow.text)

				if (key === "return" && field !== undefined) {
					studio.temperaturesSent.push({ index: field, value: fieldValue(field) })

					if (Option.isSome(studio.enterDialog))
						showDialog(infoDialogTitle, studio.enterDialog.value)
				}
			}),
		hotkey: (_pid, keys, windowId) =>
			Effect.sync(() => {
				studio.keys.push(keys.join("+"))
				studio.keyWindows.push(windowId)

				if (keys.join("+") === "cmd+a") studio.selectedAll = true
			}),
		typeText: (_pid, text) =>
			Effect.sync(() => {
				if (studio.focusedRow !== undefined) {
					typeInRow(studio.focusedRow, text)

					return
				}

				const field = studio.focusedField

				if (field === undefined) return

				const typed = studio.typingDoubles ? `${text}${text}` : text

				studio.fieldText.set(field, `${fieldValue(field)}${typed}`.slice(0, 3))
			}),
	})

	const files = PrintFiles.of({
		download: () => Effect.succeed({ path: downloadedPath, slicedPlates: studio.slicedPlates }),
		openInStudio: (path) =>
			Effect.sync(() => {
				studio.opened.push(path)
				loadingLeft = studio.loadingPolls

				if (loadingLeft === 0) finishLoad()
			}),
		studioInstalled: Effect.sync(() => studio.studioInstalled),
	})

	const controls = AppControls.of({
		pressMenuItem: (_pid, path) =>
			Effect.sync(() => {
				studio.menuPresses.push(path.join(" > "))

				if (path.join(">") === managerMenu.join(">"))
					studio.manager = Option.some({
						tab: "printer",
						rows: studio.managerRows.map((row) => ({ ...row })),
					})

				if (path.join(">") === importMenu.join(">"))
					studio.panel = Option.some(
						studio.linux ? { folder: "", files: [] } : { folder: "prints", files: ["holder.3mf"] },
					)
			}),
		hasMenuItems: () => Effect.succeed(true),
		checkboxes: () =>
			Option.match(studio.manager, {
				onNone: () => Effect.fail(new DriverError({ reason: "no such window" })),
				onSome: ({ tab, rows }) =>
					Effect.succeed(
						tab === "filament"
							? rows.map((row) => ({ ...row }))
							: [
									{ label: "", ticked: false },
									{ label: "Select All", ticked: false },
								],
					),
			}),
		toggleCheckbox: (_pid, _title, position) =>
			Effect.sync(() => {
				studio.toggles.push(position)

				if (studio.stuckRows.has(position) || Option.isNone(studio.manager)) return

				const rows = studio.manager.value.rows
				const row = rows[position]

				if (row !== undefined) rows[position] = { ...row, ticked: !row.ticked }

				followGroups(rows)
			}),
		buttonFrames: (_pid, _windowTitle, label) => Effect.succeed(studio.slotFrames.get(label) ?? []),
		closeWindow: () =>
			Effect.sync(() => {
				studio.manager = Option.none()
			}),
		fitWindow: (_pid, windowId) =>
			Effect.sync(() => {
				studio.fits.push(windowId)

				if (studio.linux) studio.mainBounds = Option.some({ width: 1918, height: 1050 })
			}),
		openPanel: () => Effect.sync(() => studio.panel),
		chooseFile: (_pid, fileName) =>
			Effect.sync(() => {
				studio.chosen.push(fileName)

				const takes = studio.linux
					? Option.isSome(studio.panel) && fileName === presetDownloadPath
					: Option.exists(studio.panel, (panel) => panel.files.includes(fileName))

				if (!takes) return false

				studio.panel = Option.none()

				const held = new Set(studio.presetFiles.map((preset) => preset.name))

				if (studio.bundle.some((preset) => held.has(preset.name)))
					showDialog("Overwrite config", overwriteShot)
				else importBundle()

				return true
			}),
		cancelOpenPanel: () =>
			Effect.sync(() => {
				studio.panel = Option.none()
			}),
		namedWindows: (_pid, title) =>
			Effect.sync(() => {
				studio.namedLookups.push(title)

				if (title !== sendDialogTitle) return []

				return [
					...(studio.sendHiddenStale
						? [
								{
									window_id: staleSendWindowId,
									title,
									mapped: false,
									hidden: true,
									listed: false,
									// Larger than the live one, so a pick by area alone would take it.
									bounds: { width: 900, height: 800 },
								},
							]
						: []),
					...(Option.isSome(studio.sendDialog)
						? [
								{
									window_id: sendWindowId,
									title,
									mapped: true,
									hidden: false,
									listed: studio.sendListed,
									bounds: { width: sendBounds.width, height: sendBounds.height },
								},
							]
						: []),
				]
			}),
		revealWindow: (_pid, windowId) =>
			Effect.sync(() => {
				studio.reveals.push(windowId)
				studio.revealTimes.push(Date.now())
			}),
		closeBox: (_pid, windowId) =>
			Effect.sync(() => {
				studio.closeBoxes.push(windowId)

				const extra = studio.shown.find((dialog) => dialog.windowId === windowId)

				if (extra !== undefined && extra.closeBoxCloses !== false) closeShown(extra.windowId)

				if (windowId === sendWindowId) studio.sendDialog = Option.none()
			}),
	})

	const presets = PresetFiles.of({
		readStudioConfig: Effect.sync(() => studio.studioConfig),
		download: () =>
			studio.downloadFails
				? Effect.fail(
						fileUnavailable("The preset file could not be fetched: the link answered 404"),
					)
				: Effect.succeed({ path: presetDownloadPath, presets: studio.bundle }),
		placeForPanel: (_path, folderName) =>
			Effect.sync(() => {
				if (!studio.panelFolders.includes(folderName)) return Option.none()

				const name = `spooled-presets-${studio.placed.length + 1}.bbsflmt`

				studio.placed.push(name)
				studio.panel = Option.map(studio.panel, (panel) => ({
					...panel,
					files: [...panel.files, name],
				}))

				return Option.some(`/fab/${folderName}/${name}`)
			}),
		removePlaced: (path) =>
			Effect.sync(() => {
				studio.removed.push(path)
			}),
		userPresets: Effect.sync(() => [...studio.presetFiles]),
		systemPreset: () => Effect.succeed(Option.none()),
	})

	const evidence = Evidence.of({
		capture: (label) =>
			Effect.sync(() => {
				studio.evidence.push(label)
				studio.keysAtCapture.push(studio.keys.length)

				return {
					screenshot: `/evidence/${label}/main.png`,
					tree: `/evidence/${label}/main.tree.md`,
				}
			}),
	})

	const linesOf = (png: Uint8Array) => shots().find((shot) => shot.png === png)?.lines ?? []

	const reader = TextReader.of({
		read: (png) => Effect.sync(() => linesOf(png)),
		readRegion: (png, region) =>
			Effect.sync(() =>
				linesOf(png).filter(
					(line) =>
						line.x >= region.x &&
						line.y >= region.y &&
						line.x + line.width <= region.x + region.width &&
						line.y + line.height <= region.y + region.height,
				),
			),
	})

	return Layer.mergeAll(
		Layer.succeed(CuaDriver, driver),
		Layer.succeed(TextReader, reader),
		Layer.succeed(DriverTiming, {
			settle: Duration.millis(1),
			dialogWait: Duration.millis(30),
			pollEvery: Duration.millis(1),
			commandTimeout: Duration.seconds(2),
			loadWait: Duration.millis(30),
			sendWait: Duration.millis(30),
			sliceWait: Duration.millis(200),
			sliceIdle: Duration.millis(50),
			printTimeout: Duration.seconds(2),
			lockWait: Duration.millis(100),
			healthTimeout: Duration.seconds(1),
			paintWait: Duration.millis(100),
			stopWait: Duration.millis(200),
			...studio.timing,
		}),
		Layer.succeed(PrintFiles, files),
		OpenedProjectsMemory,
		Layer.succeed(AppControls, controls),
		Layer.succeed(
			ScreenSession,
			ScreenSession.of({ isLocked: Effect.sync(() => studio.screenLocked) }),
		),
		Layer.succeed(PresetFiles, presets),
		Layer.succeed(Evidence, evidence),
		// Reports go nowhere unless a test provides its own inbox after this layer.
		Layer.succeed(ErrorInbox, { report: () => Effect.void }),
		Layer.succeed(StudioBackend, {
			...(studio.linux ? linuxBackend : macBackend),
			printButton: studio.printButtonDrawn ? "screen" : "tree",
		}),
		MemoryCommandStoreLive,
		MemoryPreparedPrintsLive,
		StudioLockLive,
		IdGeneratorLive,
	)
}

// The dialog as Studio leaves it after a failed send: the same window with the failure in its status line.
const sendFailedLines = (shot: Shot): Shot => ({
	...shot,
	lines: [
		...shot.lines,
		{
			text: "Failed to send the print job. Please try again.",
			x: 60,
			y: 1180,
			width: 700,
			height: 28,
		},
	],
})

type AtspiNode = {
	readonly role: string
	readonly name: string
	readonly states: ReadonlyArray<string>
	readonly children: ReadonlyArray<AtspiNode>
}

const atspiNode = (value: unknown): AtspiNode => {
	const record: Record<string, unknown> =
		typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value)) : {}
	const text = (key: string) => {
		const field = record[key]

		return typeof field === "string" ? field : ""
	}
	const list = (key: string): ReadonlyArray<unknown> => {
		const field = record[key]

		return Array.isArray(field) ? field : []
	}

	return {
		role: text("role"),
		name: text("name"),
		states: list("states").filter((state): state is string => typeof state === "string"),
		children: list("children").map(atspiNode),
	}
}

const showingNodes = (node: AtspiNode): ReadonlyArray<AtspiNode> =>
	node.states.includes("showing") ? [node, ...node.children.flatMap(showingNodes)] : []

// The Filament presets tab as the Linux helper reads it from fixtures/linux/presets-manager-filament.atspi.json: each toggle button the next node names with a label.
export const linuxManagerRows = (): Array<Checkbox> => {
	const dump = Schema.decodeUnknownSync(
		Schema.Array(Schema.Struct({ windows: Schema.Array(Schema.Unknown) })),
	)(JSON.parse(fixture("linux/presets-manager-filament.atspi.json").toString("utf8")))
	const window = dump[0]?.windows[0]
	const nodes = window === undefined ? [] : showingNodes(atspiNode(window))

	return nodes.flatMap((node, index) => {
		const after = nodes[index + 1]

		return node.role === "toggle button" && after?.role === "label"
			? [
					{
						label: after.name.replace(/\s+/gu, " ").trim(),
						ticked: node.states.includes("checked"),
					},
				]
			: []
	})
}
