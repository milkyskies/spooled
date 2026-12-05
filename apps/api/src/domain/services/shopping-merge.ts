import { Option } from "effect"

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// A reason already given is not repeated, so two assistants adding the same thing for the same job leave one line.
export const mergeReasons = (
	current: Option.Option<string>,
	added: Option.Option<string>,
): Option.Option<string> => {
	if (Option.isNone(added)) return current
	if (Option.isNone(current)) return added

	const given = current.value.split("; ")

	if (given.some((reason) => sameText(reason, added.value))) return current

	return Option.some(`${current.value}; ${added.value}`)
}

export const maxShoppingCount = 9999

export const addCounts = (current: number, added: number): number =>
	Math.min(current + added, maxShoppingCount)
