import { useEffect, useState } from "react"

export const useNow = (everyMilliseconds: number) => {
	const [now, setNow] = useState(() => new Date())

	useEffect(() => {
		const timer = window.setInterval(() => setNow(new Date()), everyMilliseconds)

		return () => window.clearInterval(timer)
	}, [everyMilliseconds])

	return now
}
