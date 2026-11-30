import { useEffect, useState } from "react"

export type CopyState = "idle" | "copied" | "failed"

const shownFor = 2000

export const useCopy = () => {
	const [state, setState] = useState<CopyState>("idle")

	// The timer restarts with each copy, so a second tap is confirmed as long as the first.
	const [copies, setCopies] = useState(0)

	useEffect(() => {
		if (copies === 0) return

		const timer = setTimeout(() => setState("idle"), shownFor)

		return () => clearTimeout(timer)
	}, [copies])

	const copy = async (text: string) => {
		try {
			await navigator.clipboard.writeText(text)
			setState("copied")
		} catch {
			setState("failed")
		}

		setCopies((count) => count + 1)
	}

	return { state, copy }
}
