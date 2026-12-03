import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { listPlatforms } from "../../application/use-case/list-platforms"
import { SetPlatformFeeInput, setPlatformFee } from "../../application/use-case/set-platform-fee"
import {
	SetPlatformRulesInput,
	setPlatformRules,
} from "../../application/use-case/set-platform-rules"
import { Failure } from "../../domain/models/failure"
import { ListedPlatform, PlatformFee } from "../../domain/models/platform"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { PlatformRuleRepository } from "../../domain/repositories/platform-rule-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const SetPlatformFeeTool = Tool.make("SetPlatformFee", {
	description:
		"Record the fee rule one marketplace charges from a given day: the percentage in basis points, any fixed fee in yen, and whether shipping is charged too. Sending the same platform and start day again replaces that rule. Fees already stored on orders never change.",
	parameters: SetPlatformFeeInput,
	success: PlatformFee,
	failure: Failure,
})

const SetPlatformRulesTool = Tool.make("SetPlatformRules", {
	description:
		"Record what one marketplace's listing form accepts: the most characters in a title, how many of them show first, the most tags, the most characters in a description and the most images. Each needs a source. An omitted rule keeps its value, and null removes it. A listing past a rule cannot go live.",
	parameters: SetPlatformRulesInput,
	success: ListedPlatform,
	failure: Failure,
})

const ListPlatformsTool = Tool.make("ListPlatforms", {
	description:
		"Read the marketplaces the business can sell on, each with its key and the fee rule in force today in Japan, or null when no rule is recorded, and the rules of its listing form, each null until recorded.",
	success: Schema.Struct({ platforms: Schema.Array(ListedPlatform) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const PlatformsToolkit = Toolkit.make(
	SetPlatformFeeTool,
	SetPlatformRulesTool,
	ListPlatformsTool,
)

export const PlatformsToolHandlersLive = PlatformsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | PlatformRepository | PlatformRuleRepository | Transactor | IdGenerator
		>()

		return {
			SetPlatformFee: (input) => setPlatformFee(input).pipe(answerTool(services)),
			SetPlatformRules: (input) => setPlatformRules(input).pipe(answerTool(services)),
			ListPlatforms: () =>
				listPlatforms({}).pipe(
					Effect.map((platforms) => ({ platforms })),
					answerTool(services),
				),
		}
	}),
)
