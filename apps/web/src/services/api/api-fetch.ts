import { Result } from "effect"
import { env } from "@/config/env"
import { failureOfAnswer, unreachable } from "@/models/failure"
import { ApiFailure, ApiKeyRefused } from "@/services/api/api-failure"
import { apiKeyStore } from "@/services/api/api-key"

const readBody = async (response: Response): Promise<unknown> => {
	const contentType = response.headers.get("content-type") ?? ""

	if (contentType.startsWith("image/")) return response.blob()

	const text = await response.text()

	if (!text) return undefined

	if (!contentType.includes("json")) return text

	// A body that is not JSON after all is kept as text, so the failure built from it shows what came back.
	return Result.getOrElse(
		Result.try(() => JSON.parse(text)),
		() => text,
	)
}

// Sends the stored key and refuses the key everywhere on a 401. Callers that stream the body use this directly.
export const authorizedFetch = async (url: string, options: RequestInit): Promise<Response> => {
	const stored = apiKeyStore.getSnapshot()

	if (stored.kind !== "present") return Promise.reject(new ApiKeyRefused())

	const headers = new Headers(options.headers)
	headers.set("Authorization", `Bearer ${stored.key}`)

	const response = await fetch(`${env.VITE_API_URL}${url}`, { ...options, headers }).catch(
		(cause: unknown) =>
			Promise.reject(options.signal?.aborted ? cause : new ApiFailure(0, unreachable(cause))),
	)

	if (response.status === 401) {
		apiKeyStore.refuse()

		return Promise.reject(new ApiKeyRefused())
	}

	return response
}

// Orval calls this for every generated request and types the result as the success body, so every other answer rejects with the Failure it carries.
export const apiFetch = async <T>(url: string, options: RequestInit): Promise<T> => {
	const response = await authorizedFetch(url, options)
	const data = await readBody(response)

	if (!response.ok) {
		return Promise.reject(new ApiFailure(response.status, failureOfAnswer(response.status, data)))
	}

	// biome-ignore lint/plugin: trusted wire boundary; Orval generated T from the same OpenAPI document the API serves.
	return data as T
}
