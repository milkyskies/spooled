export const printerSlotKeys = {
	all: ["printer-slots"] as const,
	list: () => [...printerSlotKeys.all, "list"] as const,
	mismatches: () => [...printerSlotKeys.all, "mismatches"] as const,
}
