export const workshopItemKeys = {
	all: ["workshop-items"] as const,
	list: () => [...workshopItemKeys.all, "list"] as const,
}
