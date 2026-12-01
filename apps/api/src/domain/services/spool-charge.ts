import { Option } from "effect"
import type { PrintJobNotice, SpoolWeightChange } from "../models/print-job-edit"
import type { Spool } from "../models/spool"
import type { SpoolCharge } from "../models/spool-charge"
import { Grams, PositiveGrams } from "../models/values"
import { type GramsMoved, toHundredths } from "./grams"

// A full spool, or the weight when the spool holds more.
export const fullestWeight = (spool: Pick<Spool, "netGrams" | "remainingGrams">) =>
	Grams.make(Math.max(spool.netGrams, spool.remainingGrams))

// What recording a print takes from a spool: its grams, or everything the spool still had.
export const recordedCharge = (spool: Spool, grams: number): SpoolCharge => ({
	spoolId: spool.id,
	takenGrams:
		(toHundredths(spool.remainingGrams) - toHundredths(spool.consume(grams).remainingGrams)) / 100,
	ceilingGrams: fullestWeight(spool),
})

export type ChargeCorrection = {
	readonly charge: SpoolCharge
	// None when the weight stays as it is.
	readonly weight: Option.Option<SpoolWeightChange>
	readonly notices: ReadonlyArray<PrintJobNotice>
}

type Correction = {
	readonly spool: Pick<Spool, "id" | "remainingGrams" | "netGrams">
	readonly moved: GramsMoved
	// None for a spool whose charge was never kept, which counts as having given the grams on the print.
	readonly stored: Option.Option<SpoolCharge>
	// False when the spool already weighs what it should, so only the charge follows the new grams.
	readonly changeWeight: boolean
}

// Moves a spool by the difference between the new grams and what the print really took so far. The weight never goes below 0, and never above a full spool or the highest the print has found it at. The status stays, because only a real use changes it.
export const correctCharge = ({
	spool,
	moved,
	stored,
	changeWeight,
}: Correction): ChargeCorrection => {
	const before = toHundredths(spool.remainingGrams)
	const held = Option.match(stored, {
		onNone: () => ({
			taken: toHundredths(Option.getOrElse(moved.from, () => 0)),
			ceiling: 0,
		}),
		onSome: (charge) => ({
			taken: toHundredths(charge.takenGrams),
			ceiling: toHundredths(charge.ceilingGrams),
		}),
	})
	const ceiling = Math.max(before, toHundredths(spool.netGrams), held.ceiling)
	const charge = (taken: number): SpoolCharge => ({
		spoolId: spool.id,
		takenGrams: taken / 100,
		ceilingGrams: Grams.make(ceiling / 100),
	})

	if (!changeWeight) {
		return {
			charge: charge(held.taken + toHundredths(moved.addedGrams)),
			weight: Option.none(),
			notices: [],
		}
	}

	const wanted = before - (toHundredths(Option.getOrElse(moved.to, () => 0)) - held.taken)
	const after = Math.min(ceiling, Math.max(0, wanted))
	const floored: ReadonlyArray<PrintJobNotice> =
		wanted < 0
			? [
					{
						_tag: "SpoolFloored",
						spoolId: spool.id,
						missingGrams: PositiveGrams.make(-wanted / 100),
					},
				]
			: []
	const capped: ReadonlyArray<PrintJobNotice> =
		wanted > ceiling
			? [
					{
						_tag: "SpoolCappedAtFull",
						spoolId: spool.id,
						droppedGrams: PositiveGrams.make((wanted - ceiling) / 100),
					},
				]
			: []

	return {
		charge: charge(held.taken + before - after),
		weight: Option.liftPredicate(after, (grams) => grams !== before).pipe(
			Option.map((grams) => ({
				spoolId: spool.id,
				fromGrams: spool.remainingGrams,
				toGrams: Grams.make(grams / 100),
			})),
		),
		notices: [...floored, ...capped],
	}
}
