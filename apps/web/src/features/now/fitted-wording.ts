import {
	fitsSide,
	flowLabels,
	linkedCodeText,
	linkedSerialText,
	nozzleFacts,
} from "@/features/shared/printer-setup"
import type { Bed } from "@/models/bed"
import type {
	FittedBed,
	FittedMismatch,
	FittedNozzle,
	FittedPosition,
	ReportedNozzle,
} from "@/models/fitted"
import type { Nozzle } from "@/models/nozzle"

export interface FittedItem {
	readonly key: string
	readonly name: string
	readonly facts: string
}

// One position, worded the same way for a nozzle and for the build plate.
export interface FittedView {
	readonly position: FittedPosition
	readonly item: FittedItem | undefined
	readonly emptied: boolean
	readonly reports: string | undefined
	readonly asked: boolean
	readonly candidates: ReadonlyArray<FittedItem>
	readonly choices: ReadonlyArray<FittedItem>
	readonly contradicted: boolean
	readonly mismatches: ReadonlyArray<string>
	// The code or serial saved on the item, by which the printer's report finds it.
	readonly linked: string | undefined
}

const nozzleItem = (nozzle: Nozzle): FittedItem => ({
	key: nozzle.key,
	name: nozzle.name,
	facts: nozzleFacts(nozzle),
})

const bedItem = (bed: Bed): FittedItem => ({ key: bed.key, name: bed.name, facts: bed.bedType })

// A serial that is linked to the fitted nozzle is not said twice.
const nozzleReport = (reported: ReportedNozzle | undefined, linked: string | undefined) => {
	if (!reported) return undefined

	const type = reported.flow
		? `${flowLabels[reported.flow]} (${reported.type})`
		: reported.type && `type ${reported.type}`
	const parts = [
		reported.diameterMm === undefined ? undefined : `${reported.diameterMm} mm`,
		type,
		reported.serial && reported.serial !== linked && `serial ${reported.serial}`,
	].filter(Boolean)

	return parts.length === 0 ? undefined : parts.join(", ")
}

const mismatchFields: Record<FittedMismatch["field"], string> = {
	serial: "serial",
	diameterMm: "diameter",
	flow: "flow",
	reportedId: "plate id",
}

const mismatchValue = (field: FittedMismatch["field"], value: string) => {
	if (field === "diameterMm") return `${value} mm`
	if (field === "flow") return value.replaceAll("_", " ")

	return value
}

const mismatchText = (mismatch: FittedMismatch) => {
	const reported = mismatchValue(mismatch.field, mismatch.reported)
	const recorded =
		mismatch.fitted === null ? "none" : mismatchValue(mismatch.field, mismatch.fitted)

	return `The printer reports ${mismatchFields[mismatch.field]} ${reported}, recorded is ${recorded}.`
}

export const nozzleView = (fitted: FittedNozzle, nozzles: ReadonlyArray<Nozzle>): FittedView => ({
	position: fitted.position,
	item: fitted.nozzle && nozzleItem(fitted.nozzle),
	emptied: !fitted.nozzle && fitted.assignment === "manual",
	reports: nozzleReport(fitted.reported, fitted.nozzle?.serial),
	asked: fitted.assignment === "asked",
	candidates: nozzles.filter(({ key }) => fitted.candidateKeys.includes(key)).map(nozzleItem),
	choices: nozzles
		.filter((nozzle) => !nozzle.retired && fitsSide(nozzle, fitted.position))
		.map(nozzleItem),
	contradicted: fitted.contradicted,
	mismatches: fitted.mismatches.map(mismatchText),
	linked: fitted.nozzle?.serial && linkedSerialText(fitted.nozzle.serial),
})

export const bedView = (fitted: FittedBed, beds: ReadonlyArray<Bed>): FittedView => ({
	position: fitted.position,
	item: fitted.bed && bedItem(fitted.bed),
	emptied: !fitted.bed && fitted.assignment === "manual",
	reports:
		fitted.reportedId && fitted.reportedId !== fitted.bed?.reportedId
			? `plate id ${fitted.reportedId}`
			: undefined,
	asked: fitted.assignment === "asked",
	candidates: beds.filter(({ key }) => fitted.candidateKeys.includes(key)).map(bedItem),
	choices: beds.filter((bed) => !bed.retired).map(bedItem),
	contradicted: fitted.contradicted,
	mismatches: fitted.mismatches.map(mismatchText),
	linked: fitted.bed?.reportedId && linkedCodeText(fitted.bed.reportedId),
})
