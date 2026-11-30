export const bedKeys = {
	all: ["beds"] as const,
	list: () => [...bedKeys.all, "list"] as const,
}
