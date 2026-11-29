import { Context, type Effect, type Option } from "effect"
import type { ApiKey, ApiKeyId } from "../models/api-key"
import type { ApiKeyName } from "../models/values"
import type { DbError } from "./db-error"

export type NewApiKey = Pick<ApiKey, "id" | "name" | "keyHash">

export class ApiKeyRepository extends Context.Service<
	ApiKeyRepository,
	{
		readonly findAll: () => Effect.Effect<ReadonlyArray<ApiKey>, DbError>
		// A revoked key's name is reissued with the new hash. None means an active key holds the name.
		readonly issue: (key: NewApiKey) => Effect.Effect<Option.Option<ApiKey>, DbError>
		// None means no active key has the name.
		readonly revoke: (name: ApiKeyName) => Effect.Effect<Option.Option<ApiKey>, DbError>
		readonly markUsed: (id: ApiKeyId) => Effect.Effect<void, DbError>
	}
>()("ApiKeyRepository") {}
