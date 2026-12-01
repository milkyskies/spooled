import { defineConfig } from "vitest/config"

export default defineConfig({
	test: {
		include: ["src/**/*.test.ts"],
		setupFiles: [],
		globals: false,
		// The database test files empty one shared database, so with a database they run one file at a time.
		fileParallelism: !process.env.TEST_DATABASE_URL,
	},
})
