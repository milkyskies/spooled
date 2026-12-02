import { Cause } from "effect"

// A failure in words, short enough to store.
export const reasonOf = (cause: Cause.Cause<unknown>) => {
	const error = Cause.squash(cause)
	const text =
		error instanceof Error
			? [error.name, error.message].filter((part) => part !== "").join(": ")
			: String(error)

	return text.slice(0, 500)
}
