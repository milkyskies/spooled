export const stockKeys = {
	all: ["stock"] as const,
	list: () => [...stockKeys.all, "list"] as const,
}
