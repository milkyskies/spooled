export const printerKeys = {
	all: ["printer"] as const,
	status: () => [...printerKeys.all, "status"] as const,
}
