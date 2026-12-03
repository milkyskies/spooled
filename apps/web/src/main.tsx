import "@/assets/styles.css"

import { QueryClientProvider } from "@tanstack/react-query"
import { createRouter, RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { requestPersistentStorage } from "@/lib/persist-storage"
import { queryClient } from "@/lib/query/query-client"
import { routeTree } from "./app/routeTree.gen"

const router = createRouter({ routeTree, scrollRestoration: true })

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router
	}
}

// shadcn's tokens switch on a .dark class, so follow the system setting by toggling that class.
const darkScheme = window.matchMedia("(prefers-color-scheme: dark)")
const applyScheme = () => document.documentElement.classList.toggle("dark", darkScheme.matches)
applyScheme()
darkScheme.addEventListener("change", applyScheme)

void requestPersistentStorage(navigator.storage)

const rootElement = document.getElementById("app")

if (!rootElement) {
	// biome-ignore lint/plugin: the app cannot start without index.html's root element, and nothing runs above this file to catch a failure.
	throw new Error("Root element #app not found")
}

createRoot(rootElement).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	</StrictMode>,
)
