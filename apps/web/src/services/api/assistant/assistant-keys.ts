export const assistantKeys = {
	all: ["assistants"] as const,
	list: () => [...assistantKeys.all, "list"] as const,
	writes: (actor: string | undefined, kind: string | undefined, ref: string | undefined) =>
		[...assistantKeys.all, "writes", actor, kind, ref] as const,
}
