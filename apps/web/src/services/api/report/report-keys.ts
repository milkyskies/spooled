export const reportKeys = {
	all: ["reports"] as const,
	year: (year: number) => [...reportKeys.all, "year", year] as const,
}
