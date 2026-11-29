import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { Context, Effect, Layer, Redacted } from "effect"
import { ApiKeyHash } from "../models/api-key"

export class ApiKeyGenerator extends Context.Service<
	ApiKeyGenerator,
	{
		readonly generate: () => Effect.Effect<Redacted.Redacted<string>>
	}
>()("ApiKeyGenerator") {}

export const ApiKeyGeneratorLive = Layer.succeed(ApiKeyGenerator, {
	generate: () => Effect.sync(() => Redacted.make(`spk_${randomBytes(32).toString("base64url")}`)),
})

export const hashApiKey = (key: Redacted.Redacted<string>): ApiKeyHash =>
	ApiKeyHash.make(createHash("sha256").update(Redacted.value(key)).digest("hex"))

// Takes the same time wherever the digests differ, so response times reveal nothing about a stored hash.
export const isSameHash = (left: ApiKeyHash, right: ApiKeyHash): boolean =>
	timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"))
