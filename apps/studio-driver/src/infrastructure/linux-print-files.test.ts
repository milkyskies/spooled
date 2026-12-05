import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Layer } from "effect"
import { DriverTiming } from "../domain/services/driver-timing"
import { DesktopHelper, type HelperRequest } from "./desktop-helper"
import { openThroughChooser, projectName } from "./linux-print-files"

const mainId = 100
const chooserId = 200
const askId = 300
const path = "/home/onesc/.cache/spooled-studio-driver/prints/abc/hook.gcode.3mf"
const openProject = { text: "Open Project", x: 787, y: 110, width: 129, height: 27, score: 0.99 }

type Fake = {
	page: "device" | "home"
	title: string
	chooser: boolean
	asking: boolean
	// What the chooser's Open does: load the file, do nothing, or make Studio ask about the open project.
	onOpen: "loads" | "ignores" | "asks"
	chooserOpens: boolean
	requests: Array<HelperRequest>
}

const makeFake = (overrides: Partial<Fake> = {}): Fake => ({
	page: "device",
	title: "Untitled",
	chooser: false,
	asking: false,
	onOpen: "loads",
	chooserOpens: true,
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
								...(fake.asking ? [window(askId, "Bambu Studio - Save")] : []),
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
						case "screenshot":
							return { png: fake.page, width: 1198, height: 773 }
						case "ocr":
							return request.png === "home" ? [openProject] : []
						case "click":
							if (fake.page === "home" && fake.chooserOpens) fake.chooser = true

							return null
						default:
							return null
					}
				}),
		}),
	)

const timing = Layer.succeed(DriverTiming, {
	settle: Duration.millis(1),
	dialogWait: Duration.millis(30),
	pollEvery: Duration.millis(1),
	commandTimeout: Duration.seconds(2),
	loadWait: Duration.millis(30),
	paintWait: Duration.millis(100),
	sendWait: Duration.millis(30),
	sliceWait: Duration.millis(200),
	sliceIdle: Duration.millis(50),
	printTimeout: Duration.seconds(2),
	lockWait: Duration.millis(100),
	healthTimeout: Duration.seconds(1),
})

const waits = { chooser: Duration.millis(20), project: Duration.millis(20) }

const open = (fake: Fake) =>
	openThroughChooser(path, waits).pipe(Effect.provide(Layer.merge(fakeHelper(fake), timing)))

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
})
