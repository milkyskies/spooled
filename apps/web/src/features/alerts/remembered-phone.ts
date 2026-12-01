import { useSyncExternalStore } from "react"

const storageKey = "spooled.alertPhoneId"

const listeners = new Set<() => void>()

// Storage can be unavailable, as in a private window. The page then works without knowing which phone it is on.
const read = () => {
	try {
		return window.localStorage.getItem(storageKey) ?? undefined
	} catch {
		return undefined
	}
}

const write = (change: (storage: Storage) => void) => {
	try {
		change(window.localStorage)
	} catch {
		return
	}

	for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
	listeners.add(listener)

	return () => {
		listeners.delete(listener)
	}
}

// The id this browser was registered under, kept so the app can tell when the server has dropped it.
export const rememberedPhone = {
	read,
	remember: (id: string) => write((storage) => storage.setItem(storageKey, id)),
	forget: () => write((storage) => storage.removeItem(storageKey)),
}

export const useRememberedPhone = () => useSyncExternalStore(subscribe, read)
