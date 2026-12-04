export const printerKeys = {
	all: ["printer"] as const,
	status: () => [...printerKeys.all, "status"] as const,
	history: (hours: number) => [...printerKeys.all, "history", hours] as const,
	control: () => [...printerKeys.all, "control"] as const,
	start: () => [...printerKeys.all, "start"] as const,
	plate: () => [...printerKeys.all, "plate"] as const,
	objects: () => [...printerKeys.all, "objects"] as const,
}
