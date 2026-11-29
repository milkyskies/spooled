export const filamentKeys = {
	all: ["filaments"] as const,
	list: () => [...filamentKeys.all, "list"] as const,
}
