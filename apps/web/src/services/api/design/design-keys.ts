export const designKeys = {
	all: ["designs"] as const,
	list: () => [...designKeys.all, "list"] as const,
	costs: () => [...designKeys.all, "costs"] as const,
	costsOf: (slug: string) => [...designKeys.costs(), slug] as const,
	picture: (slug: string, pictureUpdatedAt: string) =>
		[...designKeys.all, "picture", slug, pictureUpdatedAt] as const,
}
