import { Array as Arr, type Option, Order } from "effect"
import type { PlatformFee } from "../models/platform"
import { type CalendarDate, Yen } from "../models/values"

// Calendar dates written as YYYY-MM-DD sort in date order as text.
const byStart = Order.mapInput(Order.String, (rule: PlatformFee) => rule.startsOn)

export const feeRuleOn = (
	rules: ReadonlyArray<PlatformFee>,
	date: CalendarDate,
): Option.Option<PlatformFee> =>
	Arr.last(
		Arr.sort(
			rules.filter((rule) => rule.startsOn <= date),
			byStart,
		),
	)

// The percentage is rounded half up in integers, because floating point can land just under half a yen and round the wrong way.
export const feeYen = (
	rule: Pick<PlatformFee, "percentBasisPoints" | "fixedYen" | "appliesTo">,
	totals: { readonly itemsTotalYen: Yen; readonly shippingChargedYen: Yen },
): Yen => {
	const base =
		rule.appliesTo === "items"
			? BigInt(totals.itemsTotalYen)
			: BigInt(totals.itemsTotalYen) + BigInt(totals.shippingChargedYen)
	const percent = (base * BigInt(rule.percentBasisPoints) * 2n + 10_000n) / 20_000n

	return Yen.make(Number(percent) + rule.fixedYen)
}
