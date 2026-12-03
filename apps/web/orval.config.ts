import { defineConfig } from "orval"

export default defineConfig({
	spooled: {
		input: { target: "./openapi.json" },
		output: {
			mode: "single",
			target: "./src/services/api/_generated/spooled.ts",
			client: "fetch",
			override: {
				mutator: {
					path: "./src/services/api/api-fetch.ts",
					name: "apiFetch",
				},
				fetch: {
					includeHttpResponseReturnType: false,
				},
			},
		},
	},
})
