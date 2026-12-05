export const platformKeys = {
	all: ["platforms"] as const,
	list: () => [...platformKeys.all, "list"] as const,
}
