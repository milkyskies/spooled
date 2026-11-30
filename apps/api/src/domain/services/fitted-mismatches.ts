import { Option } from "effect"
import type { Bed } from "../models/bed"
import type { FittedMismatch, StoredBedPosition, StoredNozzlePosition } from "../models/fitted"
import type { Nozzle } from "../models/nozzle"
import { decodeNozzleType } from "./nozzle-type"

export type ReportedNozzleValues = Pick<
	StoredNozzlePosition,
	"reportedDiameterMm" | "reportedType" | "reportedSerial"
>

type SerialMatch = "same" | "different" | "unknown"

const serialMatch = (
	nozzle: Nozzle,
	reported: ReportedNozzleValues,
	nozzles: ReadonlyArray<Nozzle>,
): SerialMatch => {
	if (Option.isNone(reported.reportedSerial)) return "unknown"

	const serial = reported.reportedSerial.value

	if (Option.isSome(nozzle.serial)) return nozzle.serial.value === serial ? "same" : "different"

	// A serial that belongs to another nozzle cannot be this one's.
	return nozzles.some((other) => Option.contains(other.serial, serial)) ? "different" : "unknown"
}

const differing = (
	field: FittedMismatch["field"],
	fitted: Option.Option<string | number>,
	reported: Option.Option<string | number>,
): ReadonlyArray<FittedMismatch> =>
	Option.match(reported, {
		onNone: () => [],
		onSome: (value) =>
			Option.contains(fitted, value)
				? []
				: [
						{
							field,
							fitted: Option.getOrNull(Option.map(fitted, String)),
							reported: String(value),
						},
					],
	})

// Where the report and the nozzle disagree. A value the printer leaves blank and a type code that cannot be placed disagree with nothing.
export const nozzleMismatches = (
	nozzle: Nozzle,
	reported: ReportedNozzleValues,
	nozzles: ReadonlyArray<Nozzle>,
): ReadonlyArray<FittedMismatch> => [
	...(serialMatch(nozzle, reported, nozzles) === "different"
		? differing("serial", nozzle.serial, reported.reportedSerial)
		: []),
	...differing("diameterMm", Option.some(nozzle.diameterMm), reported.reportedDiameterMm),
	...differing(
		"flow",
		Option.some(nozzle.flow),
		Option.flatMap(reported.reportedType, decodeNozzleType).pipe(Option.map(({ flow }) => flow)),
	),
]

// The same serial is the same nozzle, so another difference then means its record is wrong and not that another nozzle is fitted.
export const contradictsNozzle = (
	nozzle: Nozzle,
	reported: ReportedNozzleValues,
	nozzles: ReadonlyArray<Nozzle>,
): boolean =>
	serialMatch(nozzle, reported, nozzles) !== "same" &&
	nozzleMismatches(nozzle, reported, nozzles).length > 0

// A build plate with no id of its own contradicts a report only when another one has the reported id.
export const bedMismatches = (
	bed: Bed,
	reported: Pick<StoredBedPosition, "reportedId">,
	beds: ReadonlyArray<Bed>,
): ReadonlyArray<FittedMismatch> => {
	const isKnown =
		Option.isSome(bed.reportedId) ||
		beds.some(
			(other) =>
				Option.isSome(other.reportedId) &&
				Option.contains(reported.reportedId, other.reportedId.value),
		)

	return isKnown ? differing("reportedId", bed.reportedId, reported.reportedId) : []
}
