export const plateKeys = {
	all: ["plates"] as const,
	ofDesign: (designSlug: string) => [...plateKeys.all, designSlug] as const,
}
