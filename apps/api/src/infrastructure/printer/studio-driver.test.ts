import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Redacted, Ref } from "effect"
import {
	HttpClient,
	HttpClientError,
	type HttpClientRequest,
	HttpClientResponse,
} from "effect/http"
import { DriverProgress, PrinterControl } from "../../domain/services/printer-control"
import { studioDriver } from "./studio-driver"

type Seen = { readonly url: string; readonly authorization: string | undefined }

const answering = (seen: Ref.Ref<ReadonlyArray<Seen>>, status: number, body: unknown) =>
	Layer.succeed(
		HttpClient.HttpClient,
		HttpClient.make((request: HttpClientRequest.HttpClientRequest, url) =>
			Ref.update(seen, (all) => [
				...all,
				{ url: url.toString(), authorization: request.headers.authorization },
			]).pipe(
				Effect.as(
					HttpClientResponse.fromWeb(
						request,
						new Response(JSON.stringify(body), {
							status,
							headers: { "content-type": "application/json" },
						}),
					),
				),
			),
		),
	)

const unreachable = Layer.succeed(
	HttpClient.HttpClient,
	HttpClient.make((request) =>
		Effect.fail(
			new HttpClientError.HttpClientError({
				reason: new HttpClientError.TransportError({ request, description: "connection refused" }),
			}),
		),
	),
)

const connection = { url: "http://studio-mac:4870", token: Redacted.make("driver-secret") }

const driverWith = (client: Layer.Layer<HttpClient.HttpClient>) =>
	Layer.effect(PrinterControl, studioDriver(connection)).pipe(Layer.provide(client))

const send = PrinterControl.use((control) => control.send({ kind: "pause" }))

describe("the Studio driver", () => {
	it.effect("posts the command with the token and returns the driver's id", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const id = yield* send.pipe(Effect.provide(driverWith(answering(seen, 202, { id: "c-7" }))))

			expect(id).toBe("c-7")
			expect(yield* Ref.get(seen)).toStrictEqual([
				{ url: "http://studio-mac:4870/commands", authorization: "Bearer driver-secret" },
			])
		}),
	)

	it.effect("refuses with the driver's reason on a 409", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const error = yield* send.pipe(
				Effect.flip,
				Effect.provide(driverWith(answering(seen, 409, { reason: "Pause is still running" }))),
			)

			expect(error.reason).toBe("Pause is still running")
		}),
	)

	it.effect("refuses with the driver's reason on a 503", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const error = yield* send.pipe(
				Effect.flip,
				Effect.provide(
					driverWith(answering(seen, 503, { reason: "The Device tab could not be opened" })),
				),
			)

			expect(error.reason).toBe("The Device tab could not be opened")
		}),
	)

	it.effect("says the token is wrong on a 401", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const error = yield* send.pipe(
				Effect.flip,
				Effect.provide(driverWith(answering(seen, 401, {}))),
			)

			expect(error.reason).toBe("The Studio driver refused spooled's token")
		}),
	)

	it.effect("says the Mac is not reachable when the request cannot be made", () =>
		Effect.gen(function* () {
			const error = yield* send.pipe(Effect.flip, Effect.provide(driverWith(unreachable)))

			expect(error.reason).toBe("The Mac with Bambu Studio is not reachable")
		}),
	)

	it.effect("reads a failed command with its reason", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const progress = yield* PrinterControl.use((control) => control.progress("c-7")).pipe(
				Effect.provide(
					driverWith(answering(seen, 200, { state: "failed", reason: "Lamp was not found" })),
				),
			)

			expect(progress).toStrictEqual(DriverProgress.Failed({ reason: "Lamp was not found" }))
			expect((yield* Ref.get(seen))[0]?.url).toBe("http://studio-mac:4870/commands/c-7")
		}),
	)

	it.effect("reads a finished print-prepare with its slots and prepare id", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const progress = yield* PrinterControl.use((control) => control.progress("c-8")).pipe(
				Effect.provide(
					driverWith(
						answering(seen, 200, {
							state: "sent",
							prepareId: "prep-3",
							mapping: [
								{ filament: "Bambu PETG HF", colourHex: "#FFFFFF", slot: "A2" },
								{ filament: "Generic TPU", colourHex: null, slot: "Ext" },
							],
						}),
					),
				),
			)

			expect(progress).toStrictEqual(
				DriverProgress.Prepared({
					prepareId: "prep-3",
					mapping: [
						{ filament: "Bambu PETG HF", colourHex: Option.some("#FFFFFF"), slot: "A2" },
						{ filament: "Generic TPU", colourHex: Option.none(), slot: "Ext" },
					],
				}),
			)
		}),
	)
})
