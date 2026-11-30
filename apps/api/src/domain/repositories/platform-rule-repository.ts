import { Context, type Effect, type Option } from "effect"
import type { PlatformId, PlatformRuleRecord } from "../models/platform"
import type { ShopRule, ShopRuleKey } from "../models/platform-rules"
import type { DbError } from "./db-error"

export class PlatformRuleRepository extends Context.Service<
	PlatformRuleRepository,
	{
		// The rules of every platform.
		readonly findAll: () => Effect.Effect<ReadonlyArray<PlatformRuleRecord>, DbError>
		// None removes the rule.
		readonly set: (
			platformId: PlatformId,
			rule: ShopRuleKey,
			value: Option.Option<ShopRule>,
		) => Effect.Effect<void, DbError>
	}
>()("PlatformRuleRepository") {}
