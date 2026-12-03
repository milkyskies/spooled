import { Schema } from "effect"
import { WorkshopItemKind } from "./workshop-item"

export class LevelRequiresSupply extends Schema.TaggedError<LevelRequiresSupply>()(
	"LevelRequiresSupply",
	{ kind: WorkshopItemKind },
) {
	readonly category = "invalid"
	readonly retry = "after-fix"

	override get message() {
		return `Only a supply has a level, and this item's kind is ${this.kind}. Leave the level out.`
	}
}
