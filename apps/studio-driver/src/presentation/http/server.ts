import { BunHttpServer } from "@effect/platform-bun"
import { Effect, Layer, Option, type Redacted } from "effect"
import { HttpRouter } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { ServerConfig } from "../../infrastructure/config"
import { Api } from "./api"
import { DriverHandlersLive, PresetsHandlersLive } from "./driver-handlers"
import { tokenAuthLive } from "./token-auth"

export const routesLive = (token: Redacted.Redacted<string>) =>
	Layer.mergeAll(
		HttpApiBuilder.layer(Api).pipe(Layer.provide([DriverHandlersLive, PresetsHandlersLive])),
		tokenAuthLive(token),
	)

export const HttpServerLive = Layer.unwrap(
	Effect.gen(function* () {
		const config = yield* ServerConfig

		return HttpRouter.serve(routesLive(config.token)).pipe(
			Layer.provide(
				BunHttpServer.layer(
					Option.match(config.host, {
						onNone: () => ({ port: config.port }),
						onSome: (hostname) => ({ port: config.port, hostname }),
					}),
				),
			),
		)
	}),
)
