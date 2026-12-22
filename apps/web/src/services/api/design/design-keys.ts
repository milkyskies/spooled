export const designKeys = {
	all: ["designs"] as const,
	list: () => [...designKeys.all, "list"] as const,
	costs: () => [...designKeys.all, "costs"] as const,
	costsOf: (slug: string) => [...designKeys.costs(), slug] as const,
	renders: (slug: string) => [...designKeys.all, "renders", slug] as const,
	render: (slug: string, renderId: string) => [...designKeys.renders(slug), renderId] as const,
	picture: (slug: string, pictureUpdatedAt: string) =>
		[...designKeys.all, "picture", slug, pictureUpdatedAt] as const,
}
