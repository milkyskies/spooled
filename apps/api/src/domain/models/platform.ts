import { Schema } from "effect"
import { PlatformRules, ShopRule, ShopRuleKey } from "./platform-rules"
import { CalendarDate, Name, Yen } from "./values"

export const PlatformId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("PlatformId"))
export type PlatformId = typeof PlatformId.Type

export const PlatformKey = Schema.Literals([
	"minne",
	"creema",
	"base",
	"mercari",
	"mercari_shops",
	"booth",
	"etsy",
	"other",
])
export type PlatformKey = typeof PlatformKey.Type

export class Platform extends Schema.Class<Platform>("Platform")({
	id: PlatformId,
	key: PlatformKey,
	name: Name,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export const PlatformFeeId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("PlatformFeeId"),
)
export type PlatformFeeId = typeof PlatformFeeId.Type

export const FeeAppliesTo = Schema.Literals(["items", "items_and_shipping"])
export type FeeAppliesTo = typeof FeeAppliesTo.Type

export const BasisPoints = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 10_000 }))

export class PlatformFee extends Schema.Class<PlatformFee>("PlatformFee")({
	id: PlatformFeeId,
	platformId: PlatformId,
	startsOn: CalendarDate,
	percentBasisPoints: BasisPoints,
	fixedYen: Yen,
	appliesTo: FeeAppliesTo,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class ListedPlatform extends Platform.extend<ListedPlatform>("ListedPlatform")({
	currentFee: Schema.OptionFromNullOr(PlatformFee),
	rules: PlatformRules,
}) {}

export const PlatformRuleRecord = Schema.Struct({
	platformId: PlatformId,
	rule: ShopRuleKey,
	...ShopRule.fields,
})
export type PlatformRuleRecord = typeof PlatformRuleRecord.Type
