import { Option } from "effect"
import type { Filament } from "../models/filament"
import type { FilamentWarning, FittedSetup } from "../models/filament-warning"
import type { PlateFilament, PlateRecord } from "../models/plate"
import { isTestedOn } from "./filament-tests"

// A filament whose nozzle the slice did not report is checked on every fitted setup.
export const setupsPrintingFrom = (
	setups: ReadonlyArray<FittedSetup>,
	position: PlateFilament["position"],
): ReadonlyArray<FittedSetup> =>
	Option.match(position, {
		onNone: () => setups,
		onSome: (printsFrom) => setups.filter((setup) => setup.position === printsFrom),
	})

export const filamentWarnings = (
	plate: Pick<PlateRecord, "filaments">,
	filaments: ReadonlyMap<string, Filament>,
	setups: ReadonlyArray<FittedSetup>,
): ReadonlyArray<FilamentWarning> =>
	plate.filaments.flatMap(({ filamentKey, position }) => {
		const filament = filaments.get(filamentKey)

		if (filament === undefined) return []

		const warning = {
			filamentKey,
			filamentName: filament.name,
			noLimits: Option.isNone(filament.limits),
			untestedOn: setupsPrintingFrom(setups, position).filter(
				(setup) => !isTestedOn(filament, setup),
			),
		}

		return warning.noLimits || warning.untestedOn.length > 0 ? [warning] : []
	})
