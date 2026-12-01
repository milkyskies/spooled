import { defineConfig } from "vitest/config"

export default defineConfig({
	test: {
		include: ["src/**/*.test.ts"],
		setupFiles: [],
		globals: false,
		// The database tests empty the one database they share, so two files must not run at once.
		fileParallelism: false,
	},
})
