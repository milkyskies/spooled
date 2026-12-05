import { createServer, type Server } from "node:http"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Redacted } from "effect"
import { CloudFiles } from "../../domain/services/cloud-files"
import { cloudFilesWith } from "./cloud-files"

// A local server stands for the cloud, so the test sends nothing out of the machine.
const serving = (handle: Parameters<typeof createServer>[1]) =>
	Effect.acquireRelease(
		Effect.callback<Server>((resume) => {
			const server = createServer(handle)

			server.listen(0, "127.0.0.1", () => resume(Effect.succeed(server)))
		}),
		(server) =>
			Effect.callback<void>((resume) => {
				server.closeAllConnections()
				server.close(() => resume(Effect.void))
			}),
	).pipe(
		Effect.map((server) => {
			const address = server.address()
			const port = typeof address === "object" && address !== null ? address.port : 0

			return Redacted.make(`http://127.0.0.1:${port}/file.3mf?signature=SECRET`)
		}),
	)

const fetched = (url: Redacted.Redacted<string>) =>
	CloudFiles.use((files) => files.fetch(url)).pipe(
		Effect.provide(cloudFilesWith({ maxBytes: 8, timeout: "200 millis" })),
	)

describe("the cloud file download", () => {
	it.effect("gives the body of a 200 answer", () =>
		Effect.gen(function* () {
			const url = yield* serving((_request, response) => response.end("PK-file"))
			const body = yield* fetched(url)

			expect(new TextDecoder().decode(body)).toBe("PK-file")
		}),
	)

	it.effect("fails as login for a 403 answer", () =>
		Effect.gen(function* () {
			const url = yield* serving((_request, response) => {
				response.statusCode = 403
				response.end()
			})

			expect((yield* Effect.flip(fetched(url))).kind).toBe("login")
		}),
	)

	it.effect("fails as gone for a 404 answer, and as http for another refusal", () =>
		Effect.gen(function* () {
			const gone = yield* serving((_request, response) => {
				response.statusCode = 404
				response.end()
			})
			const broken = yield* serving((_request, response) => {
				response.statusCode = 500
				response.end()
			})

			expect((yield* Effect.flip(fetched(gone))).kind).toBe("gone")
			expect((yield* Effect.flip(fetched(broken))).kind).toBe("http")
		}),
	)

	it.effect("refuses a body over the cap, with or without a length header", () =>
		Effect.gen(function* () {
			const declared = yield* serving((_request, response) => response.end("123456789"))
			const streamed = yield* serving((_request, response) => {
				response.write("12345")
				response.end("6789")
			})

			expect((yield* Effect.flip(fetched(declared))).kind).toBe("too-large")
			expect((yield* Effect.flip(fetched(streamed))).kind).toBe("too-large")
		}),
	)

	// The time limit runs on the real clock.
	it.live("stops a download that takes too long", () =>
		Effect.gen(function* () {
			const url = yield* serving((_request, response) => {
				response.write("1")
			})

			expect((yield* Effect.flip(fetched(url))).kind).toBe("timeout")
		}),
	)

	it.effect("fails as network when nothing answers", () =>
		Effect.gen(function* () {
			const failure = yield* Effect.flip(fetched(Redacted.make("http://127.0.0.1:1/file.3mf")))

			expect(failure.kind).toBe("network")
		}),
	)
})
