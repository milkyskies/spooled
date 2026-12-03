import { Schema } from "effect"
import { ApiKeyName } from "./values"

export class DuplicateApiKeyName extends Schema.TaggedError<DuplicateApiKeyName>()(
	"DuplicateApiKeyName",
	{ name: ApiKeyName },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return `An active API key named "${this.name}" already exists. Revoke it first.`
	}
}
