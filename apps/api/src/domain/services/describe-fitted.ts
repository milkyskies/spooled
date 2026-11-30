import { Option } from "effect"
import type { Bed } from "../models/bed"
import {
	Fitted,
	FittedBed,
	FittedNozzle,
	type StoredBedPosition,
	type StoredNozzlePosition,
} from "../models/fitted"
import type { NozzlePosition } from "../models/fitted-position"
import type { Nozzle } from "../models/nozzle"
import { bedMismatches, contradictsNozzle, nozzleMismatches } from "./fitted-mismatches"
import { allNozzlePositions, nozzlePosition } from "./match-fitted"
import { isFittable } from "./nozzle-side"
import { decodeNozzleType } from "./nozzle-type"

const describeNozzle = (
	position: StoredNozzlePosition,
	positions: ReadonlyArray<StoredNozzlePosition>,
	nozzles: ReadonlyArray<Nozzle>,
): FittedNozzle => {
	const held = new Set(positions.flatMap((other) => Option.toArray(other.nozzleId)))
	const nozzle = Option.fromNullishOr(
		nozzles.find(({ id }) => Option.contains(position.nozzleId, id)),
	)
	const type = Option.flatMap(position.reportedType, decodeNozzleType)
	const isSerialFree =
		Option.isSome(position.reportedSerial) &&
		!nozzles.some((other) =>
			Option.exists(other.serial, (serial) => Option.contains(position.reportedSerial, serial)),
		)

	const contradicted = Option.exists(nozzle, (fitted) =>
		contradictsNozzle(fitted, position, nozzles),
	)

	return new FittedNozzle({
		position: position.position,
		assignment: position.assignment,
		reportedAt: position.reportedAt,
		nozzle,
		reported: Option.map(position.reportedAt, () => ({
			diameterMm: position.reportedDiameterMm,
			type: position.reportedType,
			flow: Option.map(type, ({ flow }) => flow),
			material: Option.map(type, ({ material }) => material),
			serial: position.reportedSerial,
			wear: position.reportedWear,
		})),
		mismatches: Option.match(nozzle, {
			onNone: () => [],
			onSome: (fitted) => nozzleMismatches(fitted, position, nozzles),
		}),
		contradicted,
		canRemember:
			position.assignment === "manual" &&
			isSerialFree &&
			// A contradicting report comes from another nozzle, so its serial is not this one's.
			!contradicted &&
			Option.exists(nozzle, ({ serial }) => Option.isNone(serial)),
		// A candidate fitted elsewhere, retired or changed since the question was asked cannot be the answer.
		candidateKeys: nozzles
			.filter(
				(candidate) =>
					position.candidateNozzleIds.includes(candidate.id) &&
					isFittable(candidate, position.position) &&
					!held.has(candidate.id),
			)
			.map(({ key }) => key),
	})
}

const describeBed = (position: StoredBedPosition, beds: ReadonlyArray<Bed>): FittedBed => {
	const bed = Option.fromNullishOr(beds.find(({ id }) => Option.contains(position.bedId, id)))
	const mismatches = Option.match(bed, {
		onNone: () => [],
		onSome: (fitted) => bedMismatches(fitted, position, beds),
	})

	return new FittedBed({
		position: "bed",
		assignment: position.assignment,
		reportedAt: position.reportedAt,
		bed,
		reportedId: position.reportedId,
		mismatches,
		contradicted: mismatches.length > 0,
		canRemember:
			position.assignment === "manual" &&
			Option.isSome(position.reportedId) &&
			Option.exists(bed, ({ reportedId }) => Option.isNone(reportedId)),
		candidateKeys: beds
			.filter(
				({ id, retiredAt }) => position.candidateBedIds.includes(id) && Option.isNone(retiredAt),
			)
			.map(({ key }) => key),
	})
}

export const describeFitted = (
	stored: {
		readonly nozzles: ReadonlyArray<StoredNozzlePosition>
		readonly bed: StoredBedPosition
	},
	nozzles: ReadonlyArray<Nozzle>,
	beds: ReadonlyArray<Bed>,
): Fitted => {
	const positions = allNozzlePositions(stored.nozzles)
	const nozzleAt = (position: NozzlePosition) =>
		describeNozzle(nozzlePosition(positions, position), positions, nozzles)

	return new Fitted({
		leftNozzle: nozzleAt("left-nozzle"),
		rightNozzle: nozzleAt("right-nozzle"),
		bed: describeBed(stored.bed, beds),
	})
}
