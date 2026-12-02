export const plateKeys = {
	all: ["plates"] as const,
	list: () => [...plateKeys.all, "list"] as const,
	versionsOf: (plateId: string) => [...plateKeys.all, "versions", plateId] as const,
	versionPicture: (versionId: string) => [...plateKeys.all, "version-picture", versionId] as const,
	ofDesign: (designSlug: string) => [...plateKeys.all, "design", designSlug] as const,
}
