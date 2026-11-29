import { Option } from "effect"
import type { TrayValues } from "../models/printer-slot"
import type { TrayProfileKey } from "../repositories/tray-profile-repository"

// None for a tray that reports no material or no colour, which is too little to recognise a filament by.
export const trayProfileKey = ({
	material,
	colourHex,
	presetId,
}: TrayValues): Option.Option<TrayProfileKey> =>
	Option.all({
		material: Option.filter(material, (name) => name.length > 0),
		colourHex,
	}).pipe(Option.map((known) => ({ ...known, presetId })))
