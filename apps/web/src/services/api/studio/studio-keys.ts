export const studioKeys = {
	all: ["studio"] as const,
	job: () => [...studioKeys.all, "job"] as const,
	connection: () => [...studioKeys.all, "connection"] as const,
	filaments: () => [...studioKeys.all, "filaments"] as const,
}
