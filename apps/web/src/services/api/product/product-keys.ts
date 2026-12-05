export const productKeys = {
	all: ["products"] as const,
	list: () => [...productKeys.all, "list"] as const,
	cost: (sku: string) => [...productKeys.all, "cost", sku] as const,
}
