export const nozzleKeys = {
	all: ["nozzles"] as const,
	list: () => [...nozzleKeys.all, "list"] as const,
}
