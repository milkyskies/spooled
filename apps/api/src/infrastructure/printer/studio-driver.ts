import { Effect, Layer, Option, Redacted, Schema } from "effect"
import {
	FetchHttpClient,
	HttpClient,
	HttpClientRequest,
	type HttpClientResponse,
	type HttpClientRequest as Request,
} from "effect/http"
import {
	DriverFailed,
	DriverFailure,
	driverCrashed,
	driverUnreachable,
} from "../../domain/models/driver-failure"
import { StudioMappingRow } from "../../domain/models/print-start"
import {
	type DriverCommand,
	DriverProgress,
	PrinterControl,
	PrinterControlOff,
} from "../../domain/services/printer-control"
import { StudioDriverConfig, type StudioDriverConnection } from "../config"

// A driver that clicks takes a few seconds, but one that does not answer in this time is treated as unreachable.
const requestTimeout = "10 seconds"

const Accepted = Schema.Struct({ id: Schema.String })
const Refusal = Schema.Struct({ error: DriverFailure })
const Progress = Schema.Struct({
	state: Schema.Literals(["running", "sent", "failed"]),
	error: Schema.optional(DriverFailure),
	prepareId: Schema.optional(Schema.String),
	mapping: Schema.optional(Schema.Array(StudioMappingRow)),
})
const HeldPresets = Schema.Struct({
	presets: Schema.Array(
		Schema.Struct({ name: Schema.String, filamentId: Schema.OptionFromNullOr(Schema.String) }),
	),
})
const Comparison = Schema.Struct({
	missing: Schema.Array(Schema.String),
	differing: Schema.Array(
		Schema.Struct({ name: Schema.String, keys: Schema.Array(Schema.String) }),
	),
})
const SystemPresetBody = Schema.Struct({
	version: Schema.String,
	settings: Schema.Record(Schema.String, Schema.Unknown),
})

// A body spooled cannot read is a driver fault, never a thrown exception. The raw body goes into the failure so someone can see what the driver said.
const bodyOf = <A>(
	schema: Schema.Codec<A, unknown>,
	response: HttpClientResponse.HttpClientResponse,
) =>
	response.text.pipe(
		Effect.orElseSucceed(() => ""),
		Effect.flatMap((raw) =>
			Effect.try({ try: (): unknown => JSON.parse(raw), catch: () => raw }).pipe(
				Effect.flatMap(Schema.decodeUnknownEffect(schema)),
				Effect.mapError(() =>
					driverCrashed(
						`The Studio driver answered ${response.status} with a body spooled cannot read`,
						{
							status: String(response.status),
							body: raw.slice(0, 2000),
						},
					),
				),
			),
		),
	)

// A wrong token and a driver that answers nothing sensible are faults of the setup, not of Studio.
const refusedBy = (response: HttpClientResponse.HttpClientResponse) => {
	switch (response.status) {
		case 401:
			return Effect.fail(
				new DriverFailed({
					failure: {
						kind: "DriverUnreachable",
						message: "The Studio driver refused spooled's token",
						retry: "after-fix",
						fix: "Set the same STUDIO_DRIVER_TOKEN on the server and in the driver's .env on the Mac",
					},
				}),
			)
		case 409:
		case 503:
			return bodyOf(Refusal, response).pipe(
				Effect.flatMap(({ error }) => Effect.fail(new DriverFailed({ failure: error }))),
			)
		default:
			return response.text.pipe(
				Effect.orElseSucceed(() => ""),
				Effect.flatMap((raw) =>
					Effect.fail(
						driverCrashed(`The Studio driver answered ${response.status}`, {
							status: String(response.status),
							body: raw.slice(0, 2000),
						}),
					),
				),
			)
	}
}

export const studioDriver = ({ url, token }: StudioDriverConnection) =>
	Effect.gen(function* () {
		const http = yield* HttpClient.HttpClient
		const call = (request: Request.HttpClientRequest) =>
			http
				.execute(
					request.pipe(
						HttpClientRequest.prependUrl(url),
						HttpClientRequest.bearerToken(Redacted.value(token)),
						HttpClientRequest.acceptJson,
					),
				)
				.pipe(
					Effect.timeout(requestTimeout),
					Effect.mapError((error) => driverUnreachable(error.message)),
				)

		return PrinterControl.of({
			setUp: true,
			send: (command: DriverCommand) =>
				call(
					HttpClientRequest.post("/commands").pipe(HttpClientRequest.bodyJsonUnsafe(command)),
				).pipe(
					Effect.flatMap((response) =>
						response.status === 202 || response.status === 200
							? bodyOf(Accepted, response).pipe(Effect.map(({ id }) => id))
							: refusedBy(response),
					),
				),
			progress: (id) =>
				call(HttpClientRequest.get(`/commands/${encodeURIComponent(id)}`)).pipe(
					Effect.flatMap((response) =>
						response.status === 200 ? bodyOf(Progress, response) : refusedBy(response),
					),
					Effect.flatMap(
						({ state, error, prepareId, mapping }): Effect.Effect<DriverProgress, DriverFailed> => {
							switch (state) {
								case "running":
									return Effect.succeed(DriverProgress.Running())
								case "sent":
									return Effect.succeed(
										prepareId === undefined
											? DriverProgress.Sent()
											: DriverProgress.Prepared({ prepareId, mapping: mapping ?? [] }),
									)
								case "failed":
									return error === undefined
										? Effect.fail(
												driverCrashed("The Studio driver reported a failure without saying what", {
													command: id,
												}),
											)
										: Effect.succeed(DriverProgress.Failed({ failure: error }))
								default: {
									const _exhaustive: never = state
									return _exhaustive
								}
							}
						},
					),
				),
			heldPresets: call(HttpClientRequest.get("/presets/user")).pipe(
				Effect.flatMap((response) =>
					response.status === 200 ? bodyOf(HeldPresets, response) : refusedBy(response),
				),
				Effect.map(({ presets }) => presets),
			),
			comparePresets: (presets) =>
				call(
					HttpClientRequest.post("/presets/compare").pipe(
						HttpClientRequest.bodyJsonUnsafe({ presets }),
					),
				).pipe(
					Effect.flatMap((response) =>
						response.status === 200 ? bodyOf(Comparison, response) : refusedBy(response),
					),
				),
			reachable: call(HttpClientRequest.get("/health")).pipe(
				Effect.flatMap((response) => (response.status === 200 ? Effect.void : refusedBy(response))),
			),
			systemPreset: (name) =>
				call(
					HttpClientRequest.get("/presets/system").pipe(
						HttpClientRequest.setUrlParam("name", name),
					),
				).pipe(
					Effect.flatMap((response) => {
						if (response.status === 404) return Effect.succeed(Option.none())

						return response.status === 200
							? bodyOf(SystemPresetBody, response).pipe(Effect.map(Option.some))
							: refusedBy(response)
					}),
				),
		})
	})

export const PrinterControlLive = Layer.unwrap(
	Effect.gen(function* () {
		const connection = yield* StudioDriverConfig

		if (Option.isNone(connection)) {
			yield* Effect.logInfo(
				"printer control off: STUDIO_DRIVER_URL and STUDIO_DRIVER_TOKEN turn it on",
			)

			return PrinterControlOff
		}

		return Layer.effect(PrinterControl, studioDriver(connection.value)).pipe(
			Layer.provide(FetchHttpClient.layer),
		)
	}),
)
