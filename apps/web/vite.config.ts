import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
	const fileEnv = loadEnv(mode, process.cwd(), "")
	const apiProxyTarget = fileEnv.API_PROXY_TARGET || "http://localhost:3000"

	return {
		plugins: [
			tailwindcss(),
			tanstackRouter({
				target: "react",
				autoCodeSplitting: true,
				routesDirectory: "./src/app/routes",
				generatedRouteTree: "./src/app/routeTree.gen.ts",
			}),
			react(),
		],
		server: {
			// Bind to 0.0.0.0 so a phone on the same Wi-Fi can reach http://<lan-ip>:5173; the default localhost bind blocks LAN access.
			host: true,
			proxy: {
				"/api": {
					target: apiProxyTarget,
					changeOrigin: true,
				},
			},
		},
		resolve: {
			alias: {
				"@/": new URL("./src/", import.meta.url).pathname,
			},
		},
	}
})
