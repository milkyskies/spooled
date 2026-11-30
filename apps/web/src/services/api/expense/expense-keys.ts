export const expenseKeys = {
	all: ["expenses"] as const,
	year: (year: number) => [...expenseKeys.all, "year", year] as const,
}
