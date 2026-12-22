import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { getDesignRenderFile } from "../../application/use-case/get-design-render-file"
import { listDesignRenders } from "../../application/use-case/list-design-renders"
import { Slug } from "../../domain/models/values"
import {
	decoded,
	emptyDatabase,
	TestLive,
	testDatabaseUrl,
} from "../../infrastructure/db/test-database"
import { connect } from "./mcp-test-client"

const slug = Slug.make("shrimp-hotel")
const addDesign = decoded(CreateDesignInput, createDesign)

const photo = new URL("../../infrastructure/printer/fixtures/camera-picture.jpg", import.meta.url)
	.pathname

const shrimpHotel = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "shrimp-hotel", name: "Shrimp hotel" })
})

describe.skipIf(Option.isNone(testDatabaseUrl))("renders of a design through /mcp", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("adds a render from a local file, lists it with its caption, and removes it", () =>
			Effect.gen(function* () {
				yield* shrimpHotel

				const call = yield* connect
				const added = yield* call("AddDesignRender", {
					slug,
					path: photo,
					caption: "Front view",
				})

				expect(added.text).not.toContain('"isError":true')

				const [render] = yield* listDesignRenders({ slug })

				if (!render) return expect.fail("the render was not stored")

				expect(render).toMatchObject({ contentType: "image/jpeg" })
				expect(Option.getOrNull(render.caption)).toBe("Front view")

				const stored = yield* getDesignRenderFile({ slug, renderId: render.id })

				expect(stored.bytes.length).toBe(render.byteCount)

				const removed = yield* call("RemoveDesignRender", {
					slug,
					renderId: render.id,
				})

				expect(removed.text).not.toContain('"isError":true')
				expect(yield* listDesignRenders({ slug })).toEqual([])
			}),
		)

		it.effect("keeps a design's renders in the order they were added, caption optional", () =>
			Effect.gen(function* () {
				yield* shrimpHotel

				const call = yield* connect

				yield* call("AddDesignRender", { slug, path: photo, caption: "First" })
				yield* call("AddDesignRender", { slug, path: photo })

				const renders = yield* listDesignRenders({ slug })

				expect(renders.map((render) => Option.getOrNull(render.caption))).toEqual(["First", null])
			}),
		)

		it.effect("refuses a path that is not a file, and a file that is not a picture", () =>
			Effect.gen(function* () {
				yield* shrimpHotel

				const call = yield* connect
				const missing = yield* call("AddDesignRender", {
					slug,
					path: "/no/such/render.png",
				})
				const text = yield* call("AddDesignRender", {
					slug,
					path: import.meta.filename,
				})

				expect(missing.text).toContain('"isError":true')
				expect(missing.text).toContain("PictureFileUnreadable")
				expect(text.text).toContain("UnsupportedPicture")
				expect(yield* listDesignRenders({ slug })).toEqual([])
			}),
		)

		it.effect("answers a render that is not there with DesignRenderNotFound", () =>
			Effect.gen(function* () {
				yield* shrimpHotel

				const call = yield* connect
				const refused = yield* call("RemoveDesignRender", {
					slug,
					renderId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
				})

				expect(refused.text).toContain("DesignRenderNotFound")
			}),
		)
	})
})
