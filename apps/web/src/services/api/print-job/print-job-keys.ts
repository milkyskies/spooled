export const printJobKeys = {
	all: ["print-jobs"] as const,
	list: () => [...printJobKeys.all, "list"] as const,
	ofDesign: (designSlug: string) => [...printJobKeys.all, "of-design", designSlug] as const,
	one: (id: string) => [...printJobKeys.all, "one", id] as const,
	question: (id: string) => [...printJobKeys.all, "question", id] as const,
	edits: (id: string) => [...printJobKeys.all, "edits", id] as const,
	spoolCharges: (id: string) => [...printJobKeys.all, "spool-charges", id] as const,
}
