import { Context, type Effect, type Option } from "effect"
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
	{ readonly withStudio: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R> }
>()("StudioLock") {}

export class IdGenerator extends Context.Service<
	IdGenerator,
	{ readonly next: Effect.Effect<string> }
>()("IdGenerator") {}
