export const stockKeys = {
	all: ["stock"] as const,
	list: () => [...stockKeys.all, "list"] as const,
	movements: (sku: string) => [...stockKeys.all, "movements", sku] as const,
}
