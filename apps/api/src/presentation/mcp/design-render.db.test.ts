import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { addDesignRender } from "../../application/use-case/add-design-render"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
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
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])

describe.skipIf(Option.isNone(testDatabaseUrl))("renders of a design through /mcp", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("lists a render with its caption and removes it by id", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* addDesign({ slug, name: "Shrimp hotel" })
				yield* addDesignRender({ slug, caption: Option.some("Front view"), bytes: jpeg })

				const call = yield* connect
				const listed = yield* call("ListDesignRenders", { slug })

				expect(listed.text).toContain("Front view")

				const [render] = yield* listDesignRenders({ slug })

				if (!render) return expect.fail("the render was not stored")

				const removed = yield* call("RemoveDesignRender", { slug, renderId: render.id })

				expect(removed.text).not.toContain('"isError":true')
				expect(yield* listDesignRenders({ slug })).toEqual([])
			}),
		)

		it.effect("has no tool that adds a render, because the bytes go over HTTP", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				const call = yield* connect
				const refused = yield* call("AddDesignRender", { slug, path: "/x.png" })

				expect(refused.text).toContain('"error"')
			}),
		)

		it.effect("answers a render that is not there with DesignRenderNotFound", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* addDesign({ slug, name: "Shrimp hotel" })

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
