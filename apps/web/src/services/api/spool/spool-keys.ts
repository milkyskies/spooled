export const spoolKeys = {
	all: ["spools"] as const,
	list: () => [...spoolKeys.all, "list"] as const,
	changes: (id: string) => [...spoolKeys.all, "changes", id] as const,
	search: (search: string) => [...spoolKeys.all, "search", search] as const,
	colourNames: () => [...spoolKeys.all, "colour-names"] as const,
	reorder: () => [...spoolKeys.all, "reorder"] as const,
}
