import { Context } from "effect"

// Who is making the current request: the name of its API key. The stdio MCP process takes no key and keeps the default.
export const CurrentActor = Context.Reference<{ readonly name: string }>("CurrentActor", {
	defaultValue: () => ({ name: "local" }),
})
