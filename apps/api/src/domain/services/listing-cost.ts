import { Option } from "effect"
import type { LeftGap, ListingCost, UnitCostBasis } from "../models/design-costs"
import type { ListingRecord } from "../models/listing"
import type { PackagingLine } from "../models/packaging"
import type { PlatformFee } from "../models/platform"
import { type CalendarDate, Yen } from "../models/values"
import { feeRuleOn, feeYen } from "./platform-fee"

export type UnitCost = {
	readonly yen: Yen
	readonly basis: UnitCostBasis
}

const packagingYen = (
	listing: ListingRecord,
	packaging: ReadonlyArray<PackagingLine>,
): Option.Option<Yen> => {
	const lines = packaging.filter((line) => line.productId === listing.productId)

	if (lines.length === 0) return Option.none()

	return Option.some(
		Yen.make(lines.reduce((total, line) => total + line.quantity * line.unitCostYen, 0)),
	)
}

export const listingCost = ({
	listing,
	unitCost,
	packaging,
	fees,
	today,
}: {
	readonly listing: ListingRecord
	readonly unitCost: Option.Option<UnitCost>
	readonly packaging: ReadonlyArray<PackagingLine>
	readonly fees: ReadonlyArray<PlatformFee>
	readonly today: CalendarDate
}): ListingCost => {
	const rule = feeRuleOn(
		fees.filter((fee) => fee.platformId === listing.platformId),
		today,
	)
	const fee = Option.map(rule, (found) =>
		feeYen(found, { itemsTotalYen: listing.priceYen, shippingChargedYen: Yen.make(0) }),
	)
	const packed = packagingYen(listing, packaging)
	const missing: ReadonlyArray<readonly [LeftGap, Option.Option<unknown>]> = [
		["fee_rule", fee],
		["packaging", packed],
		["unit_cost", unitCost],
	]

	return {
		listingId: listing.id,
		platformKey: listing.platformKey,
		status: listing.status,
		priceYen: listing.priceYen,
		feeYen: fee,
		packagingYen: packed,
		unitCostYen: Option.map(unitCost, ({ yen }) => yen),
		unitCostBasis: Option.map(unitCost, ({ basis }) => basis),
		leftYen: Option.map(
			Option.all({ fee, packed, unitCost }),
			(known) => listing.priceYen - known.fee - known.packed - known.unitCost.yen,
		),
		gaps: missing.filter(([, value]) => Option.isNone(value)).map(([gap]) => gap),
	}
}
