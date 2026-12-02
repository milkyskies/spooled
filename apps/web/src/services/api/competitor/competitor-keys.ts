export const competitorKeys = {
	all: ["competitors"] as const,
	ofListing: (listingId: string) => [...competitorKeys.all, listingId] as const,
}
