import { BunHttpServer } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { Context, Effect, Layer, Option } from "effect"
import { HttpRouter } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { FailureLogDiscard } from "../../application/use-case/fake-failure-log"
import { SlicedFile, SlicedFileId } from "../../domain/models/sliced-file"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { FileLinks } from "../../domain/services/file-links"
import { signedFileLinks } from "../../infrastructure/files/signed-file-links"
import { PrintFilesGroup } from "./api"
import { FailureResponses, FailureResponsesLive } from "./http-failure"
import { servePrintFile } from "./sliced-file-handlers"

const fileId = SlicedFileId.make("0f3c2a1e-5b6d-4c7e-8f90-1a2b3c4d5e6f")
const bytes = new TextEncoder().encode("PK sliced")

const links = signedFileLinks(Option.some("http://ceres:3000"), new Uint8Array(32).fill(3))

const unused = () => Effect.die("not used")

const PrintFilesApi = HttpApi.make("print-files")
	.add(PrintFilesGroup)
	.middleware(FailureResponses)
	.prefix("/api")

const Handlers = HttpApiBuilder.group(PrintFilesApi, "printFiles", (handlers) =>
	handlers.handle("getPrintFile", servePrintFile).handle("getNamedPrintFile", servePrintFile),
)

const files = Context.make(FileLinks, links).pipe(
	Context.add(SlicedFileRepository, {
		store: unused,
		findWithoutModelHash: unused,
		setModelHash: unused,
		storeLoose: unused,
		findForPlate: unused,
		findForPlateAt: unused,
		find: (id) =>
			Effect.succeed(
				id === fileId
					? Option.some(
							new SlicedFile({
								id,
								filename: "hangers.gcode.3mf",
								sizeBytes: bytes.length,
								fingerprint: "f",
								storedAt: new Date(0),
								bytes,
							}),
						)
					: Option.none(),
			),
		linkJob: unused,
		findForJob: unused,
	}),
)

const makeServer = Effect.acquireRelease(
	Effect.sync(() =>
		HttpRouter.toWebHandler(
			HttpApiBuilder.layer(PrintFilesApi).pipe(
				Layer.provide(Handlers),
				Layer.provide(FailureResponsesLive),
				Layer.provide(FailureLogDiscard),
				Layer.provide(BunHttpServer.layerHttpServices),
			),
			{ disableLogger: true },
		),
	),
	(server) => Effect.promise(() => server.dispose()),
).pipe(
	Effect.map(
		(server) => (link: string) =>
			Effect.promise(async () => {
				const url = new URL(link)
				const response = await server.handler(
					new Request(`http://localhost${url.pathname}${url.search}`),
					files,
				)

				return { status: response.status, body: new Uint8Array(await response.arrayBuffer()) }
			}),
	),
)

describe("a print file's signed link", () => {
	it.live("serves the file at a link that ends in the plate's name", () =>
		Effect.gen(function* () {
			const send = yield* makeServer
			const link = yield* links.sign(fileId, "hangers")

			expect(new URL(link).pathname).toBe(`/api/print-files/${fileId}/hangers.3mf`)

			const answer = yield* send(link)

			expect(answer.status).toBe(200)
			expect(answer.body).toStrictEqual(bytes)
		}),
	)

	it.live("still serves the file at the old link with no name", () =>
		Effect.gen(function* () {
			const send = yield* makeServer
			const named = new URL(yield* links.sign(fileId, "hangers"))
			const answer = yield* send(`http://ceres:3000/api/print-files/${fileId}${named.search}`)

			expect(answer.status).toBe(200)
			expect(answer.body).toStrictEqual(bytes)
		}),
	)

	it.live("answers a wrong signature as a missing file, whatever the name", () =>
		Effect.gen(function* () {
			const send = yield* makeServer
			const answer = yield* send(
				`http://ceres:3000/api/print-files/${fileId}/hangers.3mf?expires=${Date.now() + 60_000}&signature=00`,
			)

			expect(answer.status).toBe(404)
		}),
	)
})
