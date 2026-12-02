export const reportKeys = {
	all: ["reports"] as const,
	cash: () => [...reportKeys.all, "cash"] as const,
	year: (year: number) => [...reportKeys.all, "year", year] as const,
	ownPrints: (year: number | undefined) =>
		[...reportKeys.all, "own-prints", year ?? "all"] as const,
	printStatistics: (year: number | undefined) =>
		[...reportKeys.all, "print-statistics", year ?? "all"] as const,
}
