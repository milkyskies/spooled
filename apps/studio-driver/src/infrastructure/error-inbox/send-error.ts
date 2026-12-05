// The whole error inbox client. Plain fetch and no Effect, so any project can copy this one file.
// The inbox is moss-gateway's POST /errors; see moss-gateway docs/error-inbox.md for the contract.

export type ErrorReport = {
	project: string
	eventId: string
	fingerprint?: string
	kind: string
	message: string
	fix?: string
	evidence?: string
	occurredAt?: string
}

// Resolves on 2xx and rejects otherwise. The token goes in the header only, never into an error.
export const sendError = (
	url: string,
	token: string,
	report: ErrorReport,
	options: { readonly timeoutMs?: number } = {},
): Promise<void> =>
	fetch(url, {
		method: "POST",
		headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
		body: JSON.stringify(report),
		signal: AbortSignal.timeout(options.timeoutMs ?? 5000),
	}).then(
		(response) =>
			response.ok
				? undefined
				: Promise.reject(new Error(`the error inbox at ${url} answered ${response.status}`)),
		(cause: unknown) =>
			Promise.reject(
				new Error(
					`the error inbox at ${url} could not be reached: ${cause instanceof Error ? cause.name : "unknown error"}`,
				),
			),
	)
