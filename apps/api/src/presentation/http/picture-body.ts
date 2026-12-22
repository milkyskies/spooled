import { Effect, Stream } from "effect"
import { type HttpServerRequest, HttpServerResponse } from "effect/http"
import type { DesignPicture } from "../../domain/models/design-picture"
import { MultipartPictureInvalid } from "../../domain/models/multipart-picture-invalid"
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

// A render arrives as multipart form data: the picture in a part named file, and an optional text part named caption. The body is read within the limit first, so the form parser never sees more than the limit plus the form's own framing.
export const readMultipartPicture = (
	request: HttpServerRequest.HttpServerRequest,
	maxBytes: number,
) => {
	const contentType = request.headers["content-type"] ?? ""

	return readPicture(request, maxBytes + multipartOverheadBytes).pipe(
		Effect.flatMap((body) =>
			Effect.tryPromise({
				try: () => new Response(body, { headers: { "content-type": contentType } }).formData(),
				catch: () => new MultipartPictureInvalid(),
			}),
		),
		Effect.flatMap((form) => {
			const file = form.get("file")
			const caption = form.get("caption")

			return file instanceof Blob && (typeof caption !== "string" || caption.trim().length <= 200)
				? Effect.promise(() => file.arrayBuffer()).pipe(
						Effect.map((bytes) => ({
							bytes: new Uint8Array(bytes),
							caption:
								typeof caption === "string" && caption.trim() !== "" ? caption.trim() : undefined,
						})),
					)
				: Effect.fail(new MultipartPictureInvalid())
		}),
	)
}

const multipartOverheadBytes = 64 * 1024
