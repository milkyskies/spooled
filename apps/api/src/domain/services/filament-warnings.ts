import { Option } from "effect"
import type { Filament } from "../models/filament"
import type { FilamentWarning, FittedSetup } from "../models/filament-warning"
import type { PlateRecord } from "../models/plate"
import { isTestedOn } from "./filament-tests"

// Nothing records which nozzle a plate's filament prints from, so every fitted setup is checked.
export const filamentWarnings = (
	plate: Pick<PlateRecord, "filaments">,
	filaments: ReadonlyMap<string, Filament>,
	setups: ReadonlyArray<FittedSetup>,
): ReadonlyArray<FilamentWarning> =>
	plate.filaments.flatMap(({ filamentKey }) => {
		const filament = filaments.get(filamentKey)

		if (filament === undefined) return []

		const warning = {
			filamentKey,
			filamentName: filament.name,
			noLimits: Option.isNone(filament.limits),
			untestedOn: setups.filter((setup) => !isTestedOn(filament, setup)),
		}

		return warning.noLimits || warning.untestedOn.length > 0 ? [warning] : []
	})
