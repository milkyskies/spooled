import { Effect, Option } from "effect"
import type { AxElement } from "../../domain/models/ax-element"
import type { SlotName } from "../../domain/models/command"
import type { StudioWindow } from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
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

// Selects the slot. On the real Device tab on 2026-12-04, pressing a filled slot's button also opened Materials Setting, so the answer is that window when it opened.
export const pressSlot = (pid: number, window: StudioWindow, slot: SlotButton) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming

		yield* driver.pressElement(pid, window.window_id, slot.index)
		yield* Effect.sleep(timing.settle)

		return yield* findWindow(pid, settingTitle)
	})
