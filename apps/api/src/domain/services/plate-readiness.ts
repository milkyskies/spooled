import { Option } from "effect"
import type { Filament } from "../models/filament"
import type { Fitted } from "../models/fitted"
import type { PlateFilament, PlateRecord } from "../models/plate"
import type { PrintPurpose } from "../models/print-job"
import type { SetupChange } from "../models/print-setup"
import type { PrintTemperatures } from "../models/print-temperatures"
import type { ListedPrinterSlot } from "../models/printer-slot"
import type { Readiness, ReadinessCheck, ReadinessCheckKind } from "../models/readiness"
import type { ListedSpool } from "../models/spool"
import type { Task } from "../models/task"
import { currentSetup, fittedSetups, setupChanges } from "./current-setup"
import { filamentWarnings } from "./filament-warnings"
import { SliceState, sliceState } from "./slice-state"

// Everything but the plate that decides whether it is ready.
export type ReadinessBooks = {
	readonly fitted: Fitted
	readonly filaments: ReadonlyMap<string, Filament>
	readonly spools: ReadonlyArray<
		Pick<ListedSpool, "id" | "filamentKey" | "status" | "remainingGrams">
	>
	readonly slots: ReadonlyArray<ListedPrinterSlot>
	readonly tasks: ReadonlyArray<Pick<Task, "text" | "doneAt" | "neededBeforePlates">>
}

// One reason a check does not pass.
type Finding = { readonly state: "fail" | "unknown"; readonly detail: string }

const fail = (detail: string): Finding => ({ state: "fail", detail })

const unknown = (detail: string): Finding => ({ state: "unknown", detail })

const noFilaments = unknown("The plate lists no filament.")

// A known failure outweighs what is not known, and its reasons come first.
const checkOf = (kind: ReadinessCheckKind, findings: ReadonlyArray<Finding>): ReadinessCheck => {
	const ordered = findings.toSorted(
		(a, b) => Number(a.state === "unknown") - Number(b.state === "unknown"),
	)

	return {
		kind,
		state: ordered[0]?.state ?? "pass",
		detail: Option.liftPredicate(ordered, (found) => found.length > 0).pipe(
			Option.map((found) => found.map(({ detail }) => detail).join(" ")),
		),
	}
}

const eachFilament = (
	plate: PlateRecord,
	books: ReadinessBooks,
	findings: (used: PlateFilament, filament: Filament) => ReadonlyArray<Finding>,
): ReadonlyArray<Finding> => {
	if (plate.filaments.length === 0) return [noFilaments]

	return plate.filaments.flatMap((used) => {
		const filament = books.filaments.get(used.filamentKey)

		return filament === undefined
			? [unknown(`The filament "${used.filamentKey}" is not recorded.`)]
			: findings(used, filament)
	})
}

const sliceFindings = (plate: PlateRecord, books: ReadinessBooks): ReadonlyArray<Finding> =>
	SliceState.$match(sliceState(plate, books.filaments), {
		Unreported: () => [unknown("Whether the slice is current has not been reported.")],
		Stale: ({ changed }) => [fail(`Changed since the plate was sliced: ${changed.join(", ")}.`)],
		Outdated: ({ filamentNames }) =>
			filamentNames.map((name) =>
				unknown(`${name} changed in spooled after the slice was checked.`),
			),
		Current: () => [],
	})

const describeChange = (change: SetupChange): string => {
	if (change.position === "bed") {
		return `Change the build plate from ${change.fittedBedType} to ${change.neededBedType}.`
	}

	const side = change.position === "left-nozzle" ? "left" : "right"

	return `Change the ${side} nozzle from ${change.fittedDiameterMm} mm to ${change.neededDiameterMm} mm.`
}

const setupFindings = (plate: PlateRecord, { fitted }: ReadinessBooks): ReadonlyArray<Finding> => {
	const current = currentSetup(fitted)
	const unfitted = (what: string, known: Option.Option<unknown>, contradicted: boolean) => {
		if (Option.isSome(known)) return []

		return [
			unknown(
				contradicted
					? `The printer contradicts the ${what} recorded as fitted.`
					: `Which ${what} is fitted is not known.`,
			),
		]
	}

	return [
		...(Option.isNone(plate.nozzleDiameterMm)
			? [unknown("The nozzle size the plate was sliced for is not known.")]
			: []),
		...(Option.isNone(plate.bedType)
			? [unknown("The build plate type the plate was sliced for is not known.")]
			: []),
		...unfitted("left nozzle", current.leftDiameterMm, fitted.leftNozzle.contradicted),
		...unfitted("right nozzle", current.rightDiameterMm, fitted.rightNozzle.contradicted),
		...unfitted("build plate", current.bedType, fitted.bed.contradicted),
		...setupChanges(plate, current).map((change) => fail(describeChange(change))),
	]
}

const outsideLimits = (
	{ name }: Filament,
	{ nozzleMinC, nozzleMaxC, bedC }: PrintTemperatures,
	limits: Option.Option.Value<Filament["limits"]>,
): ReadonlyArray<Finding> => {
	const outside = (part: "nozzle" | "bed", temperatureC: number, min: number, max: number) => {
		if (temperatureC >= min && temperatureC <= max) return []

		const side = temperatureC < min ? `below its lowest of ${min}` : `above its highest of ${max}`

		return [fail(`${name} prints with the ${part} at ${temperatureC} °C, ${side} °C.`)]
	}
	// Both ends of the nozzle range are checked, and a range of one temperature is reported once.
	const nozzle = [...new Set([nozzleMinC, nozzleMaxC])].flatMap((temperatureC) =>
		outside("nozzle", temperatureC, limits.nozzleMinC, limits.nozzleMaxC),
	)
	const bed = Option.toArray(bedC).flatMap((temperatureC) =>
		outside("bed", temperatureC, limits.bedMinC, limits.bedMaxC),
	)

	return [...nozzle, ...bed]
}

const temperatureFindings = (plate: PlateRecord, books: ReadinessBooks): ReadonlyArray<Finding> =>
	eachFilament(plate, books, ({ temperatures }, filament) => {
		if (Option.isNone(filament.limits)) return [fail(`${filament.name} has no limits.`)]

		if (Option.isNone(temperatures)) {
			return [unknown(`The temperatures ${filament.name} prints with are not known.`)]
		}

		return outsideLimits(filament, temperatures.value, filament.limits.value)
	})

const spoolFindings = (plate: PlateRecord, books: ReadinessBooks): ReadonlyArray<Finding> =>
	eachFilament(plate, books, ({ filamentKey, grams }, filament) => {
		const held = books.spools
			.filter((spool) => spool.filamentKey === filamentKey && spool.status !== "empty")
			.map((spool) => spool.remainingGrams)

		if (held.some((remaining) => remaining >= grams)) return []

		const most = held.length === 0 ? "None is left." : `The fullest holds ${Math.max(...held)} g.`

		return [fail(`No spool of ${filament.name} holds the ${grams} g the plate uses. ${most}`)]
	})

const testFindings = (plate: PlateRecord, books: ReadinessBooks): ReadonlyArray<Finding> => {
	if (plate.filaments.length === 0) return [noFilaments]

	const setups = fittedSetups(books.fitted)
	const untested = filamentWarnings(plate, books.filaments, setups).flatMap(
		({ filamentName, untestedOn }) => {
			const [first] = untestedOn

			if (first === undefined) return []

			const sides = untestedOn
				.map(({ position }) => (position === "left-nozzle" ? "left" : "right"))
				.join(" and ")
			const noun = untestedOn.length === 1 ? "nozzle" : "nozzles"

			return [fail(`${filamentName} is not tested on the ${sides} ${noun} with ${first.bedName}.`)]
		},
	)
	// A setup is listed for each side whose nozzle is known along with the build plate.
	const unchecked =
		setups.length < 2
			? [unknown("What is fitted is not fully known, so not every test can be checked.")]
			: []

	return [...untested, ...unchecked]
}

const asSentence = (text: string): string => (/[.!?。！？]$/u.test(text) ? text : `${text}.`)

const taskFindings = (plate: PlateRecord, { tasks }: ReadinessBooks): ReadonlyArray<Finding> =>
	tasks
		.filter(
			(task) =>
				Option.isNone(task.doneAt) &&
				task.neededBeforePlates.some((waiting) => waiting.id === plate.id),
		)
		.map((task) => fail(`Open task: ${asSentence(task.text)}`))

// A test print is how a filament gets tested, so a test run does not wait for the tested check.
export const plateReadiness = (
	plate: PlateRecord,
	books: ReadinessBooks,
	purpose: Option.Option<PrintPurpose> = Option.none(),
): Readiness => {
	const checks = [
		checkOf("slice", sliceFindings(plate, books)),
		checkOf("setup", setupFindings(plate, books)),
		checkOf("temperatures", temperatureFindings(plate, books)),
		checkOf("filament", spoolFindings(plate, books)),
		...(Option.contains(purpose, "test") ? [] : [checkOf("tested", testFindings(plate, books))]),
		checkOf("tasks", taskFindings(plate, books)),
	]

	return { ready: checks.every((check) => check.state === "pass"), checks }
}
