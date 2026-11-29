export const queueKeys = {
	all: ["queue"] as const,
	list: () => [...queueKeys.all, "list"] as const,
}
