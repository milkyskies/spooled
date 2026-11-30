export const plateKeys = {
	all: ["plates"] as const,
	list: () => [...plateKeys.all, "list"] as const,
	ofDesign: (designSlug: string) => [...plateKeys.all, "design", designSlug] as const,
}
