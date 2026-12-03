import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Redacted, Ref } from "effect"
import {
	HttpClient,
	HttpClientError,
	type HttpClientRequest,
	HttpClientResponse,
} from "effect/http"
import type { DriverFailure } from "../../domain/models/driver-failure"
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

	it.effect("refuses with the driver's failure on a 409", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const busy = {
				kind: "Busy",
				message: "Another command is still running in Studio",
				retry: "safe",
				fix: "Wait a few seconds and send the command again",
			}
			const error = yield* send.pipe(
				Effect.flip,
				Effect.provide(driverWith(answering(seen, 409, { _tag: "CommandBusy", error: busy }))),
			)

			expect(error.failure).toStrictEqual(busy)
		}),
	)

	it.effect("refuses with the driver's failure on a 503, keeping its detail", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const missing = {
				kind: "StudioMissing",
				message: "Bambu Studio is not running",
				retry: "after-fix",
				fix: "Start Bambu Studio on the Mac",
				detail: { evidence: "Studio was not running, so nothing was saved" },
			}
			const error = yield* send.pipe(
				Effect.flip,
				Effect.provide(
					driverWith(answering(seen, 503, { _tag: "StudioUnavailable", error: missing })),
				),
			)

			expect(error.failure).toStrictEqual(missing)
		}),
	)

	it.effect("says the token is wrong on a 401", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const error = yield* send.pipe(
				Effect.flip,
				Effect.provide(driverWith(answering(seen, 401, {}))),
			)

			expect(error.failure).toMatchObject({
				kind: "DriverUnreachable",
				message: "The Studio driver refused spooled's token",
				retry: "after-fix",
			})
		}),
	)

	it.effect("says the Mac is not reachable when the request cannot be made", () =>
		Effect.gen(function* () {
			const error = yield* send.pipe(Effect.flip, Effect.provide(driverWith(unreachable)))

			expect(error.failure).toMatchObject({
				kind: "DriverUnreachable",
				message: "The Mac with Bambu Studio is not reachable",
				retry: "safe",
			})
		}),
	)

	const driverKinds = [
		"StudioMissing",
		"Busy",
		"DialogOpen",
		"ControlMissing",
		"SelectionMismatch",
		"NotConfirmed",
		"PrinterRefused",
		"BadRequest",
		"FileUnavailable",
		"DriverCrashed",
		"PermissionMissing",
	] as const

	for (const kind of driverKinds) {
		it.effect(`reads a failed command of kind ${kind} unchanged`, () =>
			Effect.gen(function* () {
				const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
				const failure: DriverFailure = {
					kind,
					message: `a ${kind} failure`,
					retry: "after-fix",
					fix: "do the thing",
					detail: { dialog: "the dialog's words", screenshot: "/evidence/main.png" },
				}
				const progress = yield* PrinterControl.use((control) => control.progress("c-7")).pipe(
					Effect.provide(driverWith(answering(seen, 200, { state: "failed", error: failure }))),
				)

				expect(progress).toStrictEqual(DriverProgress.Failed({ failure }))
				expect((yield* Ref.get(seen))[0]?.url).toBe("http://studio-mac:4870/commands/c-7")
			}),
		)
	}

	it.effect(
		"turns a failure of a kind spooled does not know into DriverCrashed with the raw body",
		() =>
			Effect.gen(function* () {
				const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
				const body = {
					state: "failed",
					error: { kind: "Exploded", message: "boom", retry: "maybe" },
				}
				const error = yield* PrinterControl.use((control) => control.progress("c-7")).pipe(
					Effect.flip,
					Effect.provide(driverWith(answering(seen, 200, body))),
				)

				expect(error.failure.kind).toBe("DriverCrashed")
				expect(error.failure.retry).toBe("never")
				expect(error.failure.detail?.body).toBe(JSON.stringify(body))
			}),
	)

	it.effect("turns the old reason-only shape into DriverCrashed instead of throwing", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const error = yield* send.pipe(
				Effect.flip,
				Effect.provide(driverWith(answering(seen, 409, { reason: "Pause is still running" }))),
			)

			expect(error.failure).toMatchObject({
				kind: "DriverCrashed",
				detail: { status: "409", body: JSON.stringify({ reason: "Pause is still running" }) },
			})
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
	it.effect("reads the comparison of presets with Studio's user folder", () =>
		Effect.gen(function* () {
			const seen = yield* Ref.make<ReadonlyArray<Seen>>([])
			const comparison = {
				missing: ["ASA grey"],
				differing: [{ name: "PETG black", keys: ["nozzle_temperature"] }],
			}
			const answer = yield* PrinterControl.use((control) =>
				control.comparePresets([{ name: "PETG black", settings: {} }]),
			).pipe(Effect.provide(driverWith(answering(seen, 200, comparison))))

			expect(answer).toStrictEqual(comparison)
			expect((yield* Ref.get(seen)).map(({ url }) => url)).toStrictEqual([
				"http://studio-mac:4870/presets/compare",
			])
		}),
	)

	it.effect("says the Mac is not reachable when its health check cannot be made", () =>
		Effect.gen(function* () {
			const error = yield* PrinterControl.use((control) => control.reachable).pipe(
				Effect.provide(driverWith(unreachable)),
				Effect.flip,
			)

			expect(error.failure.kind).toBe("DriverUnreachable")
		}),
	)
})
