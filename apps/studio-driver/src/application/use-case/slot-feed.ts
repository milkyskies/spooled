import { Effect, Option } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import type { FeedCommand, SlotName } from "../../domain/models/command"
import { controlMissing, printerRefused } from "../../domain/models/failure"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { type DevicePage, readElements } from "./open-device-page"
import { answerConfirmation, refuseOpenDialog } from "./press-control"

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

const wordsFor = (command: FeedCommand) =>
	command.kind === "slot-load"
		? { label: "Load", verb: "load" as const }
		: { label: "Unload", verb: "unload" as const }

// Selects the slot on the Device tab, then presses Load or Unload and answers any confirmation. Studio loads into the nozzle the slot's AMS feeds and offers no choice of nozzle. Succeeding means the press went through; only the printer's report shows the filament moved.
export const feedSlot = (command: FeedCommand, page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming
		const { label, verb } = wordsFor(command)

		yield* refuseOpenDialog(page.pid)

		const slot = findSlotButton(page.elements, command.slot)

		if (Option.isNone(slot))
			return yield* controlMissing(`Studio's Device tab shows no slot ${command.slot}`)

		yield* driver.pressElement(page.pid, page.window.window_id, slot.value.index)
		yield* Effect.sleep(timing.settle)

		const button = findButton(yield* readElements(page.pid, page.window.window_id), label)

		if (Option.isNone(button))
			return yield* controlMissing(`Studio's Device tab shows no ${label} button`)

		if (button.value.disabled)
			return yield* printerRefused(
				Option.match(button.value.help, {
					onNone: () => `Studio shows ${label} greyed out for ${command.slot}`,
					onSome: (help) => `Studio shows ${label} greyed out for ${command.slot}: ${help}`,
				}),
				"Look at Studio's Device tab for why the printer does not take the command",
			)

		yield* Option.match(button.value.index, {
			onSome: (index) => driver.pressElement(page.pid, page.window.window_id, index),
			onNone: () => controlMissing(`Studio's ${label} button cannot be pressed`),
		})

		yield* answerConfirmation(page.pid, verb)
	})
