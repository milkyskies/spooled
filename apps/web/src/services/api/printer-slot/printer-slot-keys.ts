export const printerSlotKeys = {
	all: ["printer-slots"] as const,
	list: () => [...printerSlotKeys.all, "list"] as const,
}
