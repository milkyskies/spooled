import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import { readMultipartPicture } from "./picture-body"

const requestOf = (form: FormData) =>
	HttpServerRequest.fromWeb(new Request("http://localhost/x", { method: "POST", body: form }))

const picture = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])], "front.jpg", {
	type: "image/jpeg",
})

describe("readMultipartPicture", () => {
	it.effect("reads the file part and the caption", () =>
		Effect.gen(function* () {
			const form = new FormData()

			form.set("file", picture)
			form.set("caption", " Front view ")

			const read = yield* readMultipartPicture(requestOf(form), 1000)

			expect(Array.from(read.bytes)).toEqual([0xff, 0xd8, 0xff, 0xe0, 1])
			expect(read.caption).toBe("Front view")
		}),
	)

	it.effect("takes no caption as none", () =>
		Effect.gen(function* () {
			const form = new FormData()

			form.set("file", picture)

			expect((yield* readMultipartPicture(requestOf(form), 1000)).caption).toBeUndefined()
		}),
	)

	it.effect("refuses a form without a file part, and a caption over 200 characters", () =>
		Effect.gen(function* () {
			const none = new FormData()
			const long = new FormData()

			none.set("caption", "x")
			long.set("file", picture)
			long.set("caption", "x".repeat(201))

			expect((yield* readMultipartPicture(requestOf(none), 1000).pipe(Effect.flip))._tag).toBe(
				"MultipartPictureInvalid",
			)
			expect((yield* readMultipartPicture(requestOf(long), 1000).pipe(Effect.flip))._tag).toBe(
				"MultipartPictureInvalid",
			)
		}),
	)

	it.effect("refuses a body over the limit", () =>
		Effect.gen(function* () {
			const form = new FormData()

			form.set("file", new File([new Uint8Array(200_000)], "big.png"))

			expect((yield* readMultipartPicture(requestOf(form), 1000).pipe(Effect.flip))._tag).toBe(
				"PictureTooLarge",
			)
		}),
	)
})
