import { BunRuntime } from "@effect/platform-bun"
import { Layer } from "effect"
import { HttpServerLive } from "./presentation/http/server"
import { StudioLive } from "./studio-live"

Layer.launch(HttpServerLive.pipe(Layer.provide(StudioLive))).pipe(BunRuntime.runMain)
