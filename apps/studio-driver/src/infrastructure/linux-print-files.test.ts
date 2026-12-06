import { homedir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Duration, Effect, Layer, Option } from "effect"
import { TextReader } from "../domain/services/cua-driver"
import { DriverTiming } from "../domain/services/driver-timing"
import { type OpenedProject, OpenedProjects } from "../domain/services/opened-project"
import { clickPoint } from "../domain/services/screen-text"
import { type Shot, taskCanceledShot } from "../test-support/fake-studio"
import { unknownDialogShot, unsavedProjectShot } from "../test-support/print-dialogs"
import { DesktopHelper, type HelperRequest } from "./desktop-helper"
import { LinuxAppControlsLive, LinuxCuaDriverLive } from "./linux-desktop"
import { openThroughChooser, projectName } from "./linux-print-files"

const mainId = 100
const chooserId = 200
const askId = 300
const path = join(homedir(), ".cache", "spooled-studio-driver", "prints", "abc", "hook.gcode.3mf")
const openProject = { text: "Open Project", x: 787, y: 110, width: 129, height: 27, score: 0.99 }

type Fake = {
	page: "device" | "home"
	title: string
	chooser: boolean
	asking: boolean
	// What the chooser's Open does: load the file, do nothing, or make Studio ask about the open project.
	onOpen: "loads" | "ignores" | "asks"
	chooserOpens: boolean
	// Studio asks this as soon as Open Project is clicked, before the chooser opens. none asks nothing.
	askOnOpenProject: Option.Option<{ readonly title: string; readonly shot: Shot }>
	// What the driver pressed in that dialog.
	answers: Array<"no" | "cancel" | "other">
	// The windows Escape went to.
	escapes: Array<number>
	requests: Array<HelperRequest>
}

const makeFake = (overrides: Partial<Fake> = {}): Fake => ({
	page: "device",
	title: "Untitled",
	chooser: false,
	asking: false,
	onOpen: "loads",
	chooserOpens: true,
	askOnOpenProject: Option.none(),
	answers: [],
	escapes: [],
	requests: [],
	...overrides,
})

const mainTree = [
	'- AXApplication "Bambu Studio"',
	'  - [0] AXWindow "Untitled"',
	'    - [1] AXGroup help="Home"',
	'    - [2] AXGroup help="Device"',
].join("\n")

const chooserTree = [
	'- AXApplication "Bambu Studio"',
	'  - [0] AXWindow "Choose one file (3mf):"',
	'    - [1] AXButton "Cancel" actions=[click]',
	'    - [2] AXButton "Open" actions=[click]',
].join("\n")

const window = (window_id: number, title: string) => ({
	window_id,
	title,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 1198, height: 773 },
})

// Studio on display :77 as the helper reports it: the Home page's drawn Open Project, the GTK chooser it opens, and the main window's title.
const fakeHelper = (fake: Fake) =>
	Layer.succeed(
		DesktopHelper,
		DesktopHelper.of({
			call: (request) =>
				Effect.sync((): unknown => {
					fake.requests.push(request)

					switch (request.op) {
						case "windows":
							return [
								window(mainId, fake.title),
								...(fake.chooser ? [window(chooserId, "Choose one file (3mf):")] : []),
								...(fake.asking
									? [
											window(
												askId,
												Option.match(fake.askOnOpenProject, {
													onNone: () => "Bambu Studio - Save",
													onSome: ({ title }) => title,
												}),
											),
										]
									: []),
							]
						case "tree":
							return request.window_id === chooserId ? chooserTree : mainTree
						case "press":
							if (request.window_id === mainId && request.index === 1) fake.page = "home"

							if (request.window_id === chooserId && request.index === 1) fake.chooser = false

							if (request.window_id === chooserId && request.index === 2) {
								if (fake.onOpen === "ignores") return null

								fake.chooser = false

								if (fake.onOpen === "loads") fake.title = "hook.gcode"
								else fake.asking = true
							}

							return "action"
						case "app":
							return { pid: 4242 }
						case "screenshot":
							if (request.window_id === askId)
								return {
									png: Buffer.from(
										Option.match(fake.askOnOpenProject, {
											onNone: () => unsavedProjectShot.png,
											onSome: ({ shot }) => shot.png,
										}),
									).toString("base64"),
									width: 1400,
									height: 1384,
								}

							return { png: fake.page, width: 1198, height: 773 }
						case "ocr":
							return request.png === "home" ? [openProject] : []
						case "key":
							if (request.window_id === askId) {
								fake.escapes.push(askId)
								fake.asking = false
								fake.chooser = true
							}

							return null
						case "click":
							if (request.window_id === askId) {
								const no = pointOf("No")
								const cancel = pointOf("Cancel")

								fake.asking = false

								if (request.x === no.x && request.y === no.y) {
									fake.answers.push("no")
									fake.chooser = true
								} else if (request.x === cancel.x && request.y === cancel.y)
									fake.answers.push("cancel")
								else fake.answers.push("other")

								return null
							}

							if (fake.page === "home" && fake.chooserOpens) {
								if (Option.isSome(fake.askOnOpenProject)) fake.asking = true
								else fake.chooser = true
							}

							return null
						default:
							return null
					}
				}),
		}),
	)

const pointOf = (text: string) => {
	const found = unsavedProjectShot.lines.find((line) => line.text === text)

	return found === undefined ? { x: -1, y: -1 } : clickPoint(found)
}

// Reads the dialog the fake asks, which no pixel tells apart from another.
const readerFor = (fake: Fake) =>
	Layer.succeed(
		TextReader,
		TextReader.of({
			read: () =>
				Effect.succeed(
					Option.match(fake.askOnOpenProject, {
						onNone: () => unsavedProjectShot.lines,
						onSome: ({ shot }) => shot.lines,
					}),
				),
			readRegion: () => Effect.succeed([]),
		}),
	)

const timing = Layer.succeed(DriverTiming, {
	settle: Duration.millis(1),
	dialogWait: Duration.millis(30),
	pollEvery: Duration.millis(1),
	commandTimeout: Duration.seconds(2),
	loadWait: Duration.millis(30),
	paintWait: Duration.millis(100),
	stopWait: Duration.millis(200),
	sendWait: Duration.millis(30),
	sliceWait: Duration.millis(200),
	sliceIdle: Duration.millis(50),
	printTimeout: Duration.seconds(2),
	lockWait: Duration.millis(100),
	healthTimeout: Duration.seconds(1),
})

const waits = { chooser: Duration.millis(20), project: Duration.millis(20) }

const owned: OpenedProject = { project: "hook", path, openedAt: "2026-12-06T05:29:00.000Z" }

const open = (fake: Fake, records: ReadonlyArray<OpenedProject> = []) => {
	const opened = Layer.succeed(
		OpenedProjects,
		OpenedProjects.of({
			record: () => Effect.void,
			current: Effect.succeed(Option.fromNullishOr(records[0])),
			all: Effect.succeed(records),
			clear: Effect.void,
			syncTitle: () => Effect.void,
		}),
	)
	const helper = fakeHelper(fake)

	return openThroughChooser(path, waits).pipe(
		Effect.provide(
			Layer.mergeAll(
				helper,
				timing,
				readerFor(fake),
				opened,
				LinuxCuaDriverLive.pipe(Layer.provide(helper)),
				LinuxAppControlsLive.pipe(
					Layer.provide(helper),
					Layer.provide(timing),
					Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({}))),
					Layer.orDie,
				),
			),
		),
	)
}

describe("opening a print file through Studio's Open Project chooser", () => {
	it("names the project after the file, without .gcode.3mf", () => {
		expect(projectName(path)).toBe("hook")
	})

	it.live(
		"goes Home, clicks the drawn Open Project, types the path after Ctrl+L and presses Open",
		() => {
			const fake = makeFake()

			return Effect.gen(function* () {
				yield* open(fake)

				const acts = fake.requests.filter((request) =>
					["press", "click", "key", "type"].includes(request.op),
				)

				expect(acts).toEqual([
					{ op: "press", window_id: mainId, index: 1 },
					{ op: "click", window_id: mainId, x: 852, y: 124 },
					{ op: "key", keys: ["ctrl", "l"], window_id: chooserId },
					{ op: "type", text: path, window_id: chooserId },
					{ op: "press", window_id: chooserId, index: 2 },
				])
				expect(fake.title).toBe("hook.gcode")
			})
		},
	)

	it.live("fails with a reason when the chooser does not open", () => {
		const fake = makeFake({ chooserOpens: false })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(open(fake))

			expect(error.message).toMatch(/chooser did not open/u)
			expect(fake.requests.some((request) => request.op === "type")).toBe(false)
		})
	})

	it.live("fails and presses the chooser's Cancel when Studio never takes the file", () => {
		const fake = makeFake({ onOpen: "ignores" })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(open(fake))

			expect(error.message).toMatch(/chooser did not take hook\.gcode\.3mf/u)
			expect(fake.chooser).toBe(false)
			expect(fake.requests.at(-1)).toEqual({ op: "press", window_id: chooserId, index: 1 })
		})
	})

	it.live("hands over to print-prepare when Studio asks about the open project instead", () => {
		const fake = makeFake({ onOpen: "asks" })

		return Effect.gen(function* () {
			yield* open(fake)

			expect(fake.asking).toBe(true)
			expect(fake.title).toBe("Untitled")
		})
	})

	it.live(
		"answers No to the unsaved project prompt of a project the driver opened, then opens",
		() => {
			const fake = makeFake({
				title: "* hook",
				askOnOpenProject: Option.some({ title: "Bambu Studio - Save", shot: unsavedProjectShot }),
			})

			return Effect.gen(function* () {
				yield* open(fake, [owned])

				expect(fake.answers).toEqual(["no"])
				expect(fake.title).toBe("hook.gcode")
				expect(fake.requests.some((request) => request.op === "type")).toBe(true)
			})
		},
	)

	it.live("cancels the prompt of a project the driver did not open and fails as DialogOpen", () => {
		const fake = makeFake({
			title: "* somebody's work",
			askOnOpenProject: Option.some({ title: "Bambu Studio - Save", shot: unsavedProjectShot }),
		})

		return Effect.gen(function* () {
			const error = yield* Effect.flip(open(fake, [owned]))

			expect(error._tag).toBe("DialogOpen")
			expect(error.detail).toMatchObject({ mainTitle: "* somebody's work" })
			expect(fake.answers).toEqual(["cancel"])
			expect(fake.requests.some((request) => request.op === "type")).toBe(false)
		})
	})

	it.live("cancels the prompt when the driver recorded nothing", () => {
		const fake = makeFake({
			title: "* hook",
			askOnOpenProject: Option.some({ title: "Bambu Studio - Save", shot: unsavedProjectShot }),
		})

		return Effect.gen(function* () {
			const error = yield* Effect.flip(open(fake))

			expect(error._tag).toBe("DialogOpen")
			expect(fake.answers).toEqual(["cancel"])
		})
	})

	it.live(
		"closes a dialog it has no answer for and fails with its text, not after a timeout",
		() => {
			const fake = makeFake({
				askOnOpenProject: Option.some({ title: "Update available", shot: unknownDialogShot }),
			})

			return Effect.gen(function* () {
				const error = yield* Effect.flip(open(fake))

				expect(error._tag).toBe("DialogOpen")
				expect(error.message).toMatch(/Update available/u)
				expect(fake.answers).toEqual(["cancel"])
			})
		},
	)

	it.live("closes a task was canceled Error during the chooser wait and opens the file", () => {
		const fake = makeFake({
			onOpen: "loads",
			askOnOpenProject: Option.some({ title: "Error", shot: taskCanceledShot }),
		})

		return Effect.gen(function* () {
			yield* open(fake)

			expect(fake.escapes).toEqual([askId])
			expect(fake.answers).toEqual([])
			expect(fake.title).toBe("hook.gcode")
		})
	})

	it.live(
		"lists every window with its id and whether it shows when no dialog and no chooser appears",
		() => {
			const fake = makeFake({ chooserOpens: false })

			return Effect.gen(function* () {
				const error = yield* Effect.flip(open(fake))

				expect(error.message).toMatch(/chooser did not open/u)
				expect(error).toHaveProperty("detail.windows", "Untitled#100 on")
			})
		},
	)
})
