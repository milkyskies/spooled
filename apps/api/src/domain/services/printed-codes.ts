import { Option } from "effect"
import type { Bed } from "../models/bed"
import type { StoredBedPosition, StoredNozzlePosition } from "../models/fitted"
import type { Nozzle } from "../models/nozzle"
import { contradictsNozzle } from "./fitted-mismatches"

// The serial to save on the nozzle the owner chose for a position. A serial another nozzle has, or one in a report that contradicts the choice, belongs to another nozzle.
export const serialToLink = (position: StoredNozzlePosition, nozzles: ReadonlyArray<Nozzle>) => {
	if (position.assignment !== "manual") return Option.none()

	return Option.all({
		nozzle: Option.fromNullishOr(
			nozzles.find(({ id }) => Option.contains(position.nozzleId, id)),
		).pipe(
			Option.filter(
				(nozzle) => Option.isNone(nozzle.serial) && !contradictsNozzle(nozzle, position, nozzles),
			),
		),
		serial: Option.filter(
			position.reportedSerial,
			(reported) => !nozzles.some(({ serial }) => Option.contains(serial, reported)),
		),
	})
}

// The plate id to save on the build plate the owner chose. Another build plate with the same id does not stop it, and the owner is then asked which of the two is on.
export const plateIdToLink = (position: StoredBedPosition, beds: ReadonlyArray<Bed>) => {
	if (position.assignment !== "manual") return Option.none()

	return Option.all({
		bed: Option.fromNullishOr(beds.find(({ id }) => Option.contains(position.bedId, id))).pipe(
			Option.filter((bed) => Option.isNone(bed.reportedId)),
		),
		reportedId: position.reportedId,
	})
}
