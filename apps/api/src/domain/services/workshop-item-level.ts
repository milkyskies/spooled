import { Option, Result } from "effect"
import { LevelRequiresSupply } from "../models/level-requires-supply"
import type { WorkshopItemKind, WorkshopItemLevel } from "../models/workshop-item"

interface LevelChange {
	readonly kind: WorkshopItemKind
	readonly current: Option.Option<WorkshopItemLevel>
	readonly sent: Option.Option<WorkshopItemLevel>
}

export const settleLevel = (
	change: LevelChange,
): Result.Result<Option.Option<WorkshopItemLevel>, LevelRequiresSupply> => {
	if (change.kind === "supply") {
		return Result.succeed(
			change.sent.pipe(
				Option.orElse(() => change.current),
				Option.orElseSome((): WorkshopItemLevel => "have"),
			),
		)
	}

	if (Option.isSome(change.sent)) {
		return Result.fail(new LevelRequiresSupply({ kind: change.kind }))
	}

	return Result.succeed(Option.none())
}
