import { Option } from "effect"
import { ColourNames, FilamentColourName, SlotColourName } from "../models/colour-names"
import type { Filament } from "../models/filament"
import type { ListedPrinterSlot } from "../models/printer-slot"
import { colourWord, filamentColourName } from "./colour-name"
import { filamentsOfTray, nearestFilament } from "./match-tray"

const slotName = (slot: ListedPrinterSlot, filaments: ReadonlyArray<Filament>) =>
	Option.flatMap(slot.reportedColourHex, (hex) => {
		const candidates = filamentsOfTray(
			{
				material: slot.reportedMaterial,
				colourHex: slot.reportedColourHex,
				presetId: slot.reportedPresetId,
			},
			filaments,
		)
		const near = Option.flatMap(nearestFilament(slot.reportedColourHex, candidates), (id) =>
			Option.fromNullishOr(candidates.find((filament) => filament.id === id)),
		)

		return Option.match(near, {
			onSome: ({ name }) => Option.some(`like ${name}`),
			onNone: () => Option.map(colourWord(hex), (word) => `about ${word}`),
		})
	})

export const colourNames = (
	filaments: ReadonlyArray<Filament>,
	slots: ReadonlyArray<ListedPrinterSlot>,
): ColourNames =>
	new ColourNames({
		filaments: filaments.flatMap((filament) =>
			Option.match(filamentColourName(filament.colourHex, filament.speckleColourHex), {
				onNone: () => [],
				onSome: (name) => [new FilamentColourName({ filamentKey: filament.key, name })],
			}),
		),
		slots: slots
			.filter(({ spoolId }) => Option.isNone(spoolId))
			.flatMap((slot) =>
				Option.match(slotName(slot, filaments), {
					onNone: () => [],
					onSome: (name) => [new SlotColourName({ slot: slot.slot, name })],
				}),
			),
	})
