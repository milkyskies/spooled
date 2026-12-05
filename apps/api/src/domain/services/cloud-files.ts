import { Context, Data, type Effect, type Redacted } from "effect"
import type { CloudFileFailure } from "../models/run-file"

export class CloudFileFailed extends Data.TaggedError("CloudFileFailed")<{
	readonly kind: CloudFileFailure
}> {}

// Downloads a file the printer was sent from the cloud. The link is signed, so it stays redacted until the request is made.
export class CloudFiles extends Context.Service<
	CloudFiles,
	{
		readonly fetch: (url: Redacted.Redacted<string>) => Effect.Effect<Uint8Array, CloudFileFailed>
	}
>()("CloudFiles") {}
