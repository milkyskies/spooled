export const orderKeys = {
	all: ["orders"] as const,
	list: () => [...orderKeys.all, "list"] as const,
	toShip: () => [...orderKeys.all, "to-ship"] as const,
	year: (year: number) => [...orderKeys.all, "year", year] as const,
}
