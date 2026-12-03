import { Effect, Layer, Option, Redacted, Schema } from "effect"
import {
	FetchHttpClient,
	HttpClient,
	HttpClientRequest,
	type HttpClientResponse,
	type HttpClientRequest as Request,
} from "effect/http"
import { StudioMappingRow } from "../../domain/models/print-start"
import {
	ControlRefused,
	type DriverCommand,
	DriverProgress,
	PrinterControl,
	PrinterControlOff,
} from "../../domain/services/printer-control"
import { StudioDriverConfig, type StudioDriverConnection } from "../config"

const unreachable = "The Mac with Bambu Studio is not reachable"

// A driver that clicks takes a few seconds, but one that does not answer in this time is treated as unreachable.
const requestTimeout = "10 seconds"

const Accepted = Schema.Struct({ id: Schema.String })
const Refusal = Schema.Struct({ reason: Schema.String })
const Progress = Schema.Struct({
	state: Schema.Literals(["running", "sent", "failed"]),
	reason: Schema.optional(Schema.String),
	prepareId: Schema.optional(Schema.String),
	mapping: Schema.optional(Schema.Array(StudioMappingRow)),
})

const refused = (reason: string) => new ControlRefused({ reason })

const bodyOf = <A>(
	schema: Schema.Codec<A, unknown>,
	response: HttpClientResponse.HttpClientResponse,
) =>
	response.json.pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(schema)),
		Effect.mapError(() =>
			refused(`The Studio driver answered ${response.status} with a body spooled cannot read`),
		),
	)

const reasonOf = (response: HttpClientResponse.HttpClientResponse, otherwise: string) =>
	bodyOf(Refusal, response).pipe(
		Effect.map(({ reason }) => reason),
		Effect.orElseSucceed(() => otherwise),
		Effect.flatMap((reason) => Effect.fail(refused(reason))),
	)

// A wrong token and a driver that answers nothing sensible are faults of the setup, not of Studio.
const refusedBy = (response: HttpClientResponse.HttpClientResponse) => {
	switch (response.status) {
		case 401:
			return Effect.fail(refused("The Studio driver refused spooled's token"))
		case 409:
			return reasonOf(response, "Studio is busy with another command")
		case 503:
			return reasonOf(response, "Bambu Studio is not running")
		default:
			return Effect.fail(refused(`The Studio driver answered ${response.status}`))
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
					Effect.mapError(() => refused(unreachable)),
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
					Effect.map(({ state, reason, prepareId, mapping }) => {
						switch (state) {
							case "running":
								return DriverProgress.Running()
							case "sent":
								return prepareId === undefined
									? DriverProgress.Sent()
									: DriverProgress.Prepared({ prepareId, mapping: mapping ?? [] })
							case "failed":
								return DriverProgress.Failed({
									reason: reason ?? "Studio could not press the button",
								})
							default: {
								const _exhaustive: never = state
								return _exhaustive
							}
						}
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
