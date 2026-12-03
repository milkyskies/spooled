import { Schema } from "effect"
import { ApiKeyName } from "./values"

export class ApiKeyNotFound extends Schema.TaggedError<ApiKeyNotFound>()("ApiKeyNotFound", {
	name: ApiKeyName,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Use the name of an active key"

	override get message() {
		return `No active API key is named "${this.name}".`
	}
}
