import { env } from "@/config/env"
import { ApiKeyRefused, apiKeyStore } from "@/services/api/api-key"

const readBody = async (response: Response): Promise<unknown> => {
	const contentType = response.headers.get("content-type") ?? ""

	if (contentType.startsWith("image/")) return response.blob()

	const text = await response.text()

	if (!text) return undefined

	if (!contentType.includes("json")) return text

	return JSON.parse(text)
}

// Orval calls this for every generated request and types the result as the union of the documented responses, so the shape returned here must stay { data, status, headers }.
export const apiFetch = async <T>(url: string, options: RequestInit): Promise<T> => {
	const stored = apiKeyStore.getSnapshot()

	if (stored.kind !== "present") throw new ApiKeyRefused()

	const headers = new Headers(options.headers)
	headers.set("Authorization", `Bearer ${stored.key}`)

	const response = await fetch(`${env.VITE_API_URL}${url}`, { ...options, headers })

	if (response.status === 401) {
		apiKeyStore.refuse()
		throw new ApiKeyRefused()
	}

	const data = await readBody(response)

	// biome-ignore lint/plugin: trusted wire boundary; Orval generated T from the same OpenAPI document the API serves.
	return { data, status: response.status, headers: response.headers } as T
}
