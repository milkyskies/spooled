import { Schema } from "effect"
import { ApiKeyName } from "./values"

export class DuplicateApiKeyName extends Schema.TaggedError<DuplicateApiKeyName>()(
	"DuplicateApiKeyName",
	{ name: ApiKeyName },
) {
	override get message() {
		return `An active API key named "${this.name}" already exists. Revoke it first.`
	}
}
