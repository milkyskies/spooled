import { Context, type Effect } from "effect"
import type { DriverError } from "./cua-driver"

// The Mac's login session. While its screen is locked, macOS drops the clicks the driver posts to Studio.
export class ScreenSession extends Context.Service<
	ScreenSession,
	{ readonly isLocked: Effect.Effect<boolean, DriverError> }
>()("ScreenSession") {}
