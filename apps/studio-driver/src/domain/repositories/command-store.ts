import { Context, type Duration, type Effect, type Option } from "effect"
import type { CommandStatus } from "../models/command"

export class CommandStore extends Context.Service<
	CommandStore,
	{
		// Takes the single command slot. False while another command holds it.
		readonly claim: Effect.Effect<boolean>
		readonly release: Effect.Effect<void>
		readonly save: (id: string, status: CommandStatus) => Effect.Effect<void>
		readonly get: (id: string) => Effect.Effect<Option.Option<CommandStatus>>
	}
>()("CommandStore") {}

// Every touch of Studio, a command or a self-check, runs inside withStudio, so two never click over each other.
export class StudioLock extends Context.Service<
	StudioLock,
	{
		readonly withStudio: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
		// None when another holder keeps Studio past the wait, and the effect then never runs.
		readonly withStudioWithin: (
			wait: Duration.Duration,
		) => <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<Option.Option<A>, E, R>
	}
>()("StudioLock") {}

export class IdGenerator extends Context.Service<
	IdGenerator,
	{ readonly next: Effect.Effect<string> }
>()("IdGenerator") {}

// The print whose Send print job dialog the driver left open. A newer print-prepare replaces it, and print-send or print-cancel ends it.
export type PreparedPrint = { readonly prepareId: string; readonly dialogWindowId: number }

export class PreparedPrints extends Context.Service<
	PreparedPrints,
	{
		readonly current: Effect.Effect<Option.Option<PreparedPrint>>
		readonly set: (print: PreparedPrint) => Effect.Effect<void>
		readonly clear: Effect.Effect<void>
	}
>()("PreparedPrints") {}
