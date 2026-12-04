import { useCallback, useSyncExternalStore } from "react"

export const useMediaQuery = (query: string) => {
	const subscribe = useCallback(
		(onChange: () => void) => {
			const list = window.matchMedia(query)
			list.addEventListener("change", onChange)

			return () => list.removeEventListener("change", onChange)
		},
		[query],
	)

	return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

// The sidebar appears at this width, and from here a list page has room for its table beside a detail panel.
export const useListBesideDetail = () => useMediaQuery("(min-width: 64rem)")
