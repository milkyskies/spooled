export const queueKeys = {
	all: ["queue"] as const,
	list: () => [...queueKeys.all, "list"] as const,
	// Under the list, so every change that refetches the list refetches the planned day too.
	day: () => [...queueKeys.list(), "day"] as const,
	owed: () => [...queueKeys.all, "owed"] as const,
	changes: () => [...queueKeys.all, "changes"] as const,
	changesOf: (id: string) => [...queueKeys.changes(), id] as const,
}
