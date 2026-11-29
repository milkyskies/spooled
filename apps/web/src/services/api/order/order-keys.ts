export const orderKeys = {
	all: ["orders"] as const,
	toShip: () => [...orderKeys.all, "to-ship"] as const,
}
