export const studioKeys = {
	all: ["studio"] as const,
	job: () => [...studioKeys.all, "job"] as const,
	slotWrites: () => [...studioKeys.all, "slot-writes"] as const,
	connection: () => [...studioKeys.all, "connection"] as const,
	filaments: () => [...studioKeys.all, "filaments"] as const,
	presetSync: () => [...studioKeys.all, "preset-sync"] as const,
}
