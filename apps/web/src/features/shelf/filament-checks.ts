import { positionLabels } from "@/features/shared/printer-setup"
import type { Bed } from "@/models/bed"
import type { Filament, FilamentLimits, FilamentTest } from "@/models/filament"
import type { Fitted, NozzlePosition } from "@/models/fitted"
import type { Nozzle } from "@/models/nozzle"

// What the printer contradicts is not known to be fitted.
export const knownNozzle = (fitted: Fitted, position: NozzlePosition): Nozzle | undefined => {
	const side = position === "left-nozzle" ? fitted.leftNozzle : fitted.rightNozzle

	return side.contradicted ? undefined : side.nozzle
}

export const knownBed = (fitted: Fitted): Bed | undefined =>
	fitted.bed.contradicted ? undefined : fitted.bed.bed

const basisTexts: Record<FilamentLimits["basis"], string> = {
	maker: "From the maker.",
	other: "Not from the maker.",
	owner: "Approved by the owner.",
}

export const basisText = (limits: FilamentLimits) => basisTexts[limits.basis]

// Why the server would refuse a test there.
export const testProblem = (
	filament: Filament,
	nozzle: Nozzle,
	bed: Bed | undefined,
): string | undefined => {
	const unusable = filament.bedSettings.some(
		(setting) => setting.bedType === bed?.bedType && !setting.usable,
	)

	if (unusable) return `Must not print on ${bed?.bedType}`

	if (!filament.nozzleSettings.some((setting) => setting.diameterMm === nozzle.diameterMm)) {
		return `No settings for a ${nozzle.diameterMm} mm nozzle`
	}

	return undefined
}

type SetupState =
	| { readonly kind: "passed"; readonly test: FilamentTest }
	| { readonly kind: "failed"; readonly test: FilamentTest }
	| { readonly kind: "outdated"; readonly test: FilamentTest }
	| { readonly kind: "untested" }
	| { readonly kind: "impossible"; readonly problem: string }
	| { readonly kind: "unknown" }

export interface SetupCheck {
	readonly position: NozzlePosition
	readonly label: string
	readonly setup: string | undefined
	readonly state: SetupState
}

const setupState = (
	filament: Filament,
	position: NozzlePosition,
	nozzle: Nozzle | undefined,
	bed: Bed | undefined,
): SetupState => {
	if (!nozzle || !bed) return { kind: "unknown" }

	const problem = testProblem(filament, nozzle, bed)

	if (problem) return { kind: "impossible", problem }

	// The API sends the tests newest first.
	const there = filament.tests.filter(
		(test) =>
			test.position === position && test.nozzleKey === nozzle.key && test.bedKey === bed.key,
	)
	const current = there.find((test) => test.current)

	if (current) return { kind: current.passed ? "passed" : "failed", test: current }

	const [outdated] = there

	return outdated ? { kind: "outdated", test: outdated } : { kind: "untested" }
}

const positions: ReadonlyArray<NozzlePosition> = ["left-nozzle", "right-nozzle"]

export const setupChecks = (filament: Filament, fitted: Fitted): ReadonlyArray<SetupCheck> => {
	const bed = knownBed(fitted)

	return positions.map((position) => {
		const nozzle = knownNozzle(fitted, position)

		return {
			position,
			label: positionLabels[position],
			setup: nozzle && bed && `${nozzle.name}, ${bed.name}`,
			state: setupState(filament, position, nozzle, bed),
		}
	})
}
