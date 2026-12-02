export const queueKeys = {
	all: ["queue"] as const,
	list: () => [...queueKeys.all, "list"] as const,
	owed: () => [...queueKeys.all, "owed"] as const,
	changes: () => [...queueKeys.all, "changes"] as const,
	changesOf: (id: string) => [...queueKeys.changes(), id] as const,
}
