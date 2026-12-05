/// <reference types="vite/client" />

export const env = {
	VITE_API_URL: import.meta.env.VITE_API_URL ?? "",
	VITE_FAB_COMMIT_URL: import.meta.env.VITE_FAB_COMMIT_URL ?? "",
}
