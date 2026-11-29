import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { ListPlatformsInput, listPlatforms } from "../../application/use-case/list-platforms"
import { SetPlatformFeeInput, setPlatformFee } from "../../application/use-case/set-platform-fee"
import { ListedPlatform, PlatformFee } from "../../domain/models/platform"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const SetPlatformFeeTool = Tool.make("SetPlatformFee", {
	description:
		"Record the fee rule one marketplace charges from a given day: the percentage in basis points, any fixed fee in yen, and whether shipping is charged too. Sending the same platform and start day again replaces that rule. Fees already stored on orders never change.",
	parameters: SetPlatformFeeInput,
	success: PlatformFee,
})

const ListPlatformsTool = Tool.make("ListPlatforms", {
	description:
		"Read the marketplaces the business can sell on, each with its key and the fee rule in force today in Japan, or null when no rule is recorded.",
	parameters: ListPlatformsInput,
	success: Schema.Struct({ platforms: Schema.Array(ListedPlatform) }),
}).annotate(Tool.Readonly, true)

export const PlatformsToolkit = Toolkit.make(SetPlatformFeeTool, ListPlatformsTool)

export const PlatformsToolHandlersLive = PlatformsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<PlatformRepository | IdGenerator>()

		return {
			SetPlatformFee: (input) => setPlatformFee(input).pipe(Effect.provide(services), Effect.orDie),
			ListPlatforms: (input) =>
				listPlatforms(input).pipe(
					Effect.map((platforms) => ({ platforms })),
					Effect.provide(services),
					Effect.orDie,
				),
		}
	}),
)
