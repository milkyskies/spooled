export const spoolKeys = {
	all: ["spools"] as const,
	list: () => [...spoolKeys.all, "list"] as const,
}
