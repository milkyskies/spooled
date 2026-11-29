const storageKey = "spooled.apiKey"

export type ApiKeyState =
	| { readonly kind: "missing" }
	| { readonly kind: "refused" }
	| { readonly kind: "present"; readonly key: string }

const readStoredKey = (): ApiKeyState => {
	const stored = window.localStorage.getItem(storageKey)

	if (!stored) return { kind: "missing" }

	return { kind: "present", key: stored }
}

let state: ApiKeyState = readStoredKey()
const listeners = new Set<() => void>()

const publish = (next: ApiKeyState) => {
	state = next

	for (const listener of listeners) listener()
}

export const apiKeyStore = {
	getSnapshot: (): ApiKeyState => state,

	subscribe: (listener: () => void) => {
		listeners.add(listener)

		return () => {
			listeners.delete(listener)
		}
	},

	save: (key: string) => {
		window.localStorage.setItem(storageKey, key)
		publish({ kind: "present", key })
	},

	forget: () => {
		window.localStorage.removeItem(storageKey)
		publish({ kind: "missing" })
	},

	refuse: () => {
		window.localStorage.removeItem(storageKey)
		publish({ kind: "refused" })
	},
}

export class ApiKeyRefused extends Error {
	override readonly name = "ApiKeyRefused"

	constructor() {
		super("The API refused the stored key.")
	}
}
