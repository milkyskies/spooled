export const shoppingKeys = {
	all: ["shopping"] as const,
	needed: () => [...shoppingKeys.all, "needed"] as const,
	recent: () => [...shoppingKeys.all, "recent"] as const,
}
