export const printJobKeys = {
	all: ["print-jobs"] as const,
	ofDesign: (designSlug: string) => [...printJobKeys.all, designSlug] as const,
}
