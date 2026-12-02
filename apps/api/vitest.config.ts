import { defineConfig } from "vitest/config"

export default defineConfig({
	test: {
		projects: [
			{
				test: { name: "unit", include: ["src/**/*.test.ts"], exclude: ["src/**/*.db.test.ts"] },
			},
			{
				// The database tests share one database and empty it, so their files run one at a time.
				test: { name: "database", include: ["src/**/*.db.test.ts"], fileParallelism: false },
			},
		],
	},
})
