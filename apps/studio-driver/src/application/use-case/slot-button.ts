import { Effect, Option } from "effect"
import type { AxElement } from "../../domain/models/ax-element"
import type { SlotName } from "../../domain/models/command"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver, type DriverError } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { findSlotsOnScreen, type Point } from "../../domain/services/screen-text"
import { StudioBackend } from "../../domain/services/studio-backend"
import { readDevicePage, readElements } from "./open-device-page"
import { findWindow } from "./studio-steps"

export const settingTitle = "Materials Setting"

const sameTitle = (element: AxElement, slot: SlotName) =>
	Option.exists(element.title, (title) => title === slot || title.startsWith(`${slot} `))

// The Device tab lists each AMS slot twice: its name above, which re-reads the spool's RFID, and the slot itself below, titled with the material it holds. The slot is the later one. The external holder has only the slot.
export const findSlotButton = (elements: ReadonlyArray<AxElement>, slot: SlotName) =>
	Option.fromNullishOr(
		elements.findLast(
			(element) =>
				element.role === "AXButton" && Option.isSome(element.index) && sameTitle(element, slot),
		),
	).pipe(Option.flatMap((element) => Option.all({ index: element.index, title: element.title })))

export type SlotButton = { readonly index: number; readonly title: string }

// A slot as the driver reaches it. On the Mac it is the accessibility button, whose title also names the button for the pencil's frame. On Linux it is the painted box read from the screenshot, which has no button title.
export type Slot = {
	readonly press: Effect.Effect<void, DriverError, CuaDriver>
	readonly button: Option.Option<string>
	// What the slot's box shows, read from the screen on Linux. The Mac's tree titles an empty slot and a slot it has not read alike, so there it is none.
	readonly material: Option.Option<string>
	// Where Studio paints the slot's pencil, read from the screen on Linux. On the Mac the pencil is placed from the button's frame, so there it is none.
	readonly pencil: Option.Option<Point>
}

export const findSlot = (pid: number, window: StudioWindow, slot: SlotName) =>
	Effect.gen(function* () {
		const { slotFinder } = yield* StudioBackend

		if (slotFinder === "tree")
			return findSlotButton(yield* readElements(pid, window.window_id), slot).pipe(
				Option.map(
					(button): Slot => ({
						press: CuaDriver.use((driver) =>
							driver.pressElement(pid, window.window_id, button.index),
						),
						button: Option.some(button.title),
						material: Option.none(),
						pencil: Option.none(),
					}),
				),
			)

		const { lines } = yield* readDevicePage(window)

		return Option.fromNullishOr(findSlotsOnScreen(lines).get(slot)).pipe(
			Option.map(
				(box): Slot => ({
					press: CuaDriver.use((driver) =>
						driver.clickAt(pid, window.window_id, box.at.x, box.at.y),
					),
					button: Option.none(),
					material: Option.some(box.material),
					pencil: box.pencil,
				}),
			),
		)
	})

// Selects the slot. On the real Device tab on 2026-12-04, pressing a filled slot's button also opened Materials Setting, so the answer is that window when it opened.
export const pressSlot = (pid: number, slot: Slot) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming

		yield* slot.press
		yield* Effect.sleep(timing.settle)

		return yield* findWindow(pid, settingTitle)
	})
