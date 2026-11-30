import { Effect, Stream } from "effect"
import { type HttpServerRequest, HttpServerResponse } from "effect/http"
import type { DesignPicture } from "../../domain/models/design-picture"
import { PictureTooLarge } from "../../domain/models/picture-too-large"

const joined = (first: Uint8Array, second: Uint8Array): Uint8Array => {
	const both = new Uint8Array(first.length + second.length)
	both.set(first)
	both.set(second, first.length)

	return both
}

// Stops as soon as the limit is passed, because a request can name no length or a false one.
export const readPicture = (request: HttpServerRequest.HttpServerRequest, maxBytes: number) =>
	request.stream.pipe(
		Stream.orDie,
		Stream.runFoldEffect(
			() => new Uint8Array(),
			(read: Uint8Array, chunk) =>
				read.length + chunk.length > maxBytes
					? Effect.fail(new PictureTooLarge({ maxBytes }))
					: Effect.succeed(joined(read, chunk)),
		),
	)

// nosniff holds the browser to the type found in the file's own bytes.
export const pictureResponse = (picture: Pick<DesignPicture, "bytes" | "contentType">) =>
	HttpServerResponse.uint8Array(picture.bytes, {
		contentType: picture.contentType,
		headers: { "x-content-type-options": "nosniff", "cache-control": "private, no-cache" },
	})
