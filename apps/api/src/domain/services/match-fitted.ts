import { Option } from "effect"
import type { Bed } from "../models/bed"
import { StoredBedPosition, StoredNozzlePosition } from "../models/fitted"
import type { NozzlePosition } from "../models/fitted-position"
import type { FittedReport, NozzleReport } from "../models/fitted-report"
import type { Nozzle } from "../models/nozzle"
import { bedMismatches, contradictsNozzle } from "./fitted-mismatches"
import { isFittable } from "./nozzle-side"
import { decodeNozzleType } from "./nozzle-type"

const nozzlePositions: ReadonlyArray<NozzlePosition> = ["left-nozzle", "right-nozzle"]

const blankNozzlePosition = (position: NozzlePosition) =>
	new StoredNozzlePosition({
		position,
		nozzleId: Option.none(),
		reportedDiameterMm: Option.none(),
		reportedType: Option.none(),
		reportedSerial: Option.none(),
		reportedWear: Option.none(),
		reportedAt: Option.none(),
		assignment: "auto",
		candidateNozzleIds: [],
	})

// A position with nothing stored yet is blank.
export const nozzlePosition = (
	stored: ReadonlyArray<StoredNozzlePosition>,
	position: NozzlePosition,
): StoredNozzlePosition =>
	stored.find((known) => known.position === position) ?? blankNozzlePosition(position)

export const allNozzlePositions = (
	stored: ReadonlyArray<StoredNozzlePosition>,
): ReadonlyArray<StoredNozzlePosition> =>
	nozzlePositions.map((position) => nozzlePosition(stored, position))

export const bedPosition = (stored: ReadonlyArray<StoredBedPosition>): StoredBedPosition =>
	stored[0] ??
	new StoredBedPosition({
		position: "bed",
		bedId: Option.none(),
		reportedId: Option.none(),
		reportedAt: Option.none(),
		assignment: "auto",
		candidateBedIds: [],
	})

const hasSerial = (nozzle: Nozzle, { reportedSerial }: StoredNozzlePosition) =>
	Option.isSome(nozzle.serial) && Option.contains(reportedSerial, nozzle.serial.value)

const isReportedElsewhere = (
	nozzle: Nozzle,
	position: StoredNozzlePosition,
	positions: ReadonlyArray<StoredNozzlePosition>,
) => positions.some((other) => other.position !== position.position && hasSerial(nozzle, other))

// A nozzle with the reported serial is the one, and without it every nozzle that fits the side and agrees with the report could be. A blank serial, and a type code that cannot be placed, match nothing.
const nozzleCandidates = (
	position: StoredNozzlePosition,
	positions: ReadonlyArray<StoredNozzlePosition>,
	nozzles: ReadonlyArray<Nozzle>,
): ReadonlyArray<Nozzle> => {
	const fitting = nozzles.filter((nozzle) => isFittable(nozzle, position.position))
	const exact = fitting.filter((nozzle) => hasSerial(nozzle, position))

	if (exact.length > 0) return exact

	const isPlaced = Option.exists(position.reportedType, (code) =>
		Option.isSome(decodeNozzleType(code)),
	)

	if (!isPlaced || Option.isNone(position.reportedDiameterMm)) return []

	return fitting.filter(
		(nozzle) =>
			!contradictsNozzle(nozzle, position, nozzles) &&
			!isReportedElsewhere(nozzle, position, positions),
	)
}

// Nothing published says what a plate id means, so a build plate matches by its recorded id alone.
const bedCandidates = (position: StoredBedPosition, beds: ReadonlyArray<Bed>): ReadonlyArray<Bed> =>
	beds.filter(
		(bed) =>
			Option.isNone(bed.retiredAt) &&
			Option.isSome(bed.reportedId) &&
			Option.contains(position.reportedId, bed.reportedId.value),
	)

// Nothing is fitted, and nobody said that this is so.
const isOpen = (position: StoredNozzlePosition) =>
	position.assignment !== "manual" && Option.isNone(position.nozzleId)

// Fills every open position that has one possible nozzle, and asks about the rest. A nozzle that two open positions could both hold is asked about at both.
export const fillOpenNozzles = (
	positions: ReadonlyArray<StoredNozzlePosition>,
	nozzles: ReadonlyArray<Nozzle>,
): ReadonlyArray<StoredNozzlePosition> => {
	const held = new Set(positions.flatMap((position) => Option.toArray(position.nozzleId)))
	const choices = positions.map((position) => ({
		position,
		candidates: isOpen(position)
			? nozzleCandidates(position, positions, nozzles).filter((nozzle) => !held.has(nozzle.id))
			: [],
	}))
	const certain = choices.find(
		({ position, candidates }) =>
			candidates.length === 1 &&
			!choices.some(
				(other) =>
					other.position !== position &&
					other.candidates.some((nozzle) => candidates.includes(nozzle)),
			),
	)

	// One nozzle less can leave another position with a single choice.
	if (certain !== undefined) {
		return fillOpenNozzles(
			positions.map((position) =>
				position === certain.position
					? new StoredNozzlePosition({
							...position,
							nozzleId: Option.fromNullishOr(certain.candidates[0]?.id),
							assignment: "auto",
							candidateNozzleIds: [],
						})
					: position,
			),
			nozzles,
		)
	}

	return choices.map(({ position, candidates }) =>
		isOpen(position)
			? new StoredNozzlePosition({
					...position,
					assignment: candidates.length > 0 ? "asked" : "auto",
					candidateNozzleIds: candidates.map((nozzle) => nozzle.id),
				})
			: position,
	)
}

export const fillOpenBed = (
	position: StoredBedPosition,
	beds: ReadonlyArray<Bed>,
): StoredBedPosition => {
	if (position.assignment === "manual" || Option.isSome(position.bedId)) return position

	const candidates = bedCandidates(position, beds)
	const [only, second] = candidates
	const isCertain = only !== undefined && second === undefined

	return new StoredBedPosition({
		...position,
		bedId: isCertain ? Option.some(only.id) : Option.none(),
		assignment: candidates.length > 1 ? "asked" : "auto",
		candidateBedIds: isCertain ? [] : candidates.map((bed) => bed.id),
	})
}

const sameValue = <A>(one: Option.Option<A>, other: Option.Option<A>) =>
	Option.getOrNull(one) === Option.getOrNull(other)

const withReport = (
	stored: StoredNozzlePosition,
	report: NozzleReport | undefined,
	now: Date,
): StoredNozzlePosition => {
	if (report === undefined) return stored

	const reported = {
		reportedDiameterMm: report.diameterMm ?? stored.reportedDiameterMm,
		reportedType: report.type ?? stored.reportedType,
		reportedSerial: report.serial ?? stored.reportedSerial,
		reportedWear: report.wear ?? stored.reportedWear,
	}
	const isRepeated =
		Option.isSome(stored.reportedAt) &&
		sameValue(stored.reportedDiameterMm, reported.reportedDiameterMm) &&
		sameValue(stored.reportedType, reported.reportedType) &&
		sameValue(stored.reportedSerial, reported.reportedSerial) &&
		sameValue(stored.reportedWear, reported.reportedWear)

	if (isRepeated) return stored

	return new StoredNozzlePosition({ ...stored, ...reported, reportedAt: Option.some(now) })
}

// Wear is left out, because it says nothing about which nozzle it is.
const isSameNozzleReport = (one: StoredNozzlePosition, other: StoredNozzlePosition) =>
	Option.isSome(one.reportedAt) === Option.isSome(other.reportedAt) &&
	sameValue(one.reportedDiameterMm, other.reportedDiameterMm) &&
	sameValue(one.reportedType, other.reportedType) &&
	sameValue(one.reportedSerial, other.reportedSerial)

// A repeated report changes nothing, so a restart never undoes a manual choice.
const keepsNozzle = (
	before: StoredNozzlePosition,
	after: StoredNozzlePosition,
	positions: ReadonlyArray<StoredNozzlePosition>,
	nozzles: ReadonlyArray<Nozzle>,
): boolean => {
	const fitted = nozzles.find((nozzle) => Option.contains(after.nozzleId, nozzle.id))

	if (fitted !== undefined && isReportedElsewhere(fitted, after, positions)) return false

	if (isSameNozzleReport(before, after)) return true

	if (fitted === undefined) return false

	return after.assignment === "manual"
		? !contradictsNozzle(fitted, after, nozzles)
		: nozzleCandidates(after, positions, nozzles).includes(fitted)
}

// Both nozzle positions after a report.
export const applyNozzleReport = (
	stored: ReadonlyArray<StoredNozzlePosition>,
	reports: FittedReport["nozzles"],
	nozzles: ReadonlyArray<Nozzle>,
	now: Date,
): ReadonlyArray<StoredNozzlePosition> => {
	const before = allNozzlePositions(stored)
	const reported = before.map((position) =>
		withReport(
			position,
			reports.find((report) => report.position === position.position),
			now,
		),
	)

	if (reported.every((position, index) => position === before[index])) return before

	const released = reported.map((position, index) =>
		keepsNozzle(before[index] ?? position, position, reported, nozzles)
			? position
			: new StoredNozzlePosition({
					...position,
					nozzleId: Option.none(),
					assignment: "auto",
					candidateNozzleIds: [],
				}),
	)
	const filled = fillOpenNozzles(released, nozzles)
	const held = new Set(filled.flatMap((position) => Option.toArray(position.nozzleId)))

	// A manual choice with nothing to replace it stays, so the owner sees what the report contradicts.
	return filled.map((position, index) => {
		const chosen = before[index]?.assignment === "manual" ? before[index].nozzleId : Option.none()
		const isUnanswered =
			Option.isNone(position.nozzleId) && position.candidateNozzleIds.length === 0

		if (!isUnanswered || Option.isNone(chosen) || held.has(chosen.value)) return position

		return new StoredNozzlePosition({ ...position, nozzleId: chosen, assignment: "manual" })
	})
}

// The bed position after a report. The contradicted manual choice stays here too when no build plate replaces it.
export const applyBedReport = (
	before: StoredBedPosition,
	reportedId: Option.Option<string>,
	beds: ReadonlyArray<Bed>,
	now: Date,
): StoredBedPosition => {
	if (Option.isSome(before.reportedAt) && sameValue(before.reportedId, reportedId)) return before

	const reported = new StoredBedPosition({
		...before,
		reportedId,
		reportedAt: Option.some(now),
	})
	const fitted = beds.find((bed) => Option.contains(reported.bedId, bed.id))

	if (
		fitted !== undefined &&
		reported.assignment === "manual" &&
		bedMismatches(fitted, reported, beds).length === 0
	) {
		return reported
	}

	const filled = fillOpenBed(
		new StoredBedPosition({
			...reported,
			bedId: Option.none(),
			assignment: "auto",
			candidateBedIds: [],
		}),
		beds,
	)
	const isUnanswered = Option.isNone(filled.bedId) && filled.candidateBedIds.length === 0

	return isUnanswered && fitted !== undefined && reported.assignment === "manual"
		? reported
		: filled
}
