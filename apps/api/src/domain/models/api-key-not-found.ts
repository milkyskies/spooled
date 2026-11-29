import { Schema } from "effect"
import { ApiKeyName } from "./values"

export class ApiKeyNotFound extends Schema.TaggedError<ApiKeyNotFound>()("ApiKeyNotFound", {
	name: ApiKeyName,
}) {
	override get message() {
		return `No active API key is named "${this.name}".`
	}
}
