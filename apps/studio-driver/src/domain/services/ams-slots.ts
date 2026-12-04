import { Option, Result } from "effect"
import type { AxElement } from "../models/ax-element"
import { SlotName } from "../models/command"
import type { TextLine } from "./screen-text"

export type AmsSlot = {
	readonly slot: SlotName
	// The tree index of the slot itself, never of its name.
	readonly button: number
	// "PETG" from "A3 PETG"; none when the slot is empty.
	readonly material: Option.Option<string>
}

const sameTitle = (element: AxElement, slot: SlotName) =>
	Option.exists(element.title, (title) => title === slot || title.startsWith(`${slot} `))

const slotElement = (elements: ReadonlyArray<AxElement>, slot: SlotName) =>
	Option.fromNullishOr(
		elements.findLast(
			(element) =>
				element.role === "AXButton" && Option.isSome(element.index) && sameTitle(element, slot),
		),
	)

// The Device tab lists each AMS slot twice: its name above, which re-reads the spool's RFID, and the slot itself below, titled with the material it holds. The slot is the later one. The external holder has only the slot.
export const findSlotButton = (elements: ReadonlyArray<AxElement>, slot: SlotName) =>
	slotElement(elements, slot).pipe(Option.flatMap((element) => element.index))

// Every slot the tree shows, in tree order, which is left to right on screen: A1 to A4, then Ext.
export const amsSlots = (elements: ReadonlyArray<AxElement>): ReadonlyArray<AmsSlot> =>
	SlotName.literals
		.flatMap((slot) =>
			Option.toArray(
				Option.flatMap(slotElement(elements, slot), (element) =>
					Option.map(element.index, (button) => ({
						slot,
						button,
						material: element.title.pipe(
							Option.map((title) => title.slice(slot.length).trim()),
							Option.filter((material) => material !== ""),
						),
					})),
				),
			),
		)
		.toSorted((a, b) => a.button - b.button)

const folded = (text: string) => text.trim().replace(/\s+/gu, " ").toLowerCase()

const holds = (slot: AmsSlot, material: string) =>
	Option.exists(slot.material, (held) => folded(held) === folded(material))

// The OCR line of the slot's material: the k-th line by x whose text equals the material, where k is the slot's place among the tree's slots with that material. Vision cannot read the slot names, which Studio draws inside a refresh icon, but it reads the materials under them. Fails when the counts differ, as with a second AMS.
export const findPencilLine = (
	lines: ReadonlyArray<TextLine>,
	slots: ReadonlyArray<AmsSlot>,
	target: AmsSlot,
): Result.Result<TextLine, { readonly wanted: number; readonly seen: number }> => {
	if (Option.isNone(target.material)) return Result.fail({ wanted: 0, seen: 0 })

	const material = target.material.value
	const same = slots.filter((slot) => holds(slot, material))
	const shown = lines
		.filter((line) => folded(line.text) === folded(material))
		.toSorted((a, b) => a.x - b.x)
	const line = shown[same.findIndex((slot) => slot.slot === target.slot)]

	if (shown.length !== same.length || line === undefined)
		return Result.fail({ wanted: same.length, seen: shown.length })

	return Result.succeed(line)
}

// Measured on talos's Device tab, 2026-12-04: the pencil's centre is 22 points below the material's centre.
export const pencilBelowMaterial = 22
