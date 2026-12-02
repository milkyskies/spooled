export const actionKeys = {
	all: ["actions"] as const,
	needingYou: () => [...actionKeys.all, "needing-you"] as const,
}
