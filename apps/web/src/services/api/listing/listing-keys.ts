export const listingKeys = {
	all: ["listings"] as const,
	list: () => [...listingKeys.all, "list"] as const,
	file: (fileId: string) => [...listingKeys.all, "file", fileId] as const,
}
