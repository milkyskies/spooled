import { Schema } from "effect"
import { ApiKeyName } from "./values"

export const ApiKeyId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ApiKeyId"))
export type ApiKeyId = typeof ApiKeyId.Type

export const ApiKeyHash = Schema.String.check(
	Schema.isPattern(/^[0-9a-f]{64}$/u, { expected: "a sha256 digest written in hex" }),
).pipe(Schema.brand("ApiKeyHash"))
export type ApiKeyHash = typeof ApiKeyHash.Type

export class ApiKey extends Schema.Class<ApiKey>("ApiKey")({
	id: ApiKeyId,
	name: ApiKeyName,
	keyHash: ApiKeyHash,
	revokedAt: Schema.OptionFromNullOr(Schema.Date),
	lastUsedAt: Schema.OptionFromNullOr(Schema.Date),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
