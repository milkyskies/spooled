export const alertKeys = {
	all: ["alerts"] as const,
	overview: () => [...alertKeys.all, "overview"] as const,
}
