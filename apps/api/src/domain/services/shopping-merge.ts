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

const levelReasons = ["Low", "Out"]

// A supply's level stands in the reason as Low or Out, and a new level replaces the old one instead of adding to it.
export const withLevelReason = (
	current: Option.Option<string>,
	level: string,
): Option.Option<string> => {
	const others = Option.match(current, {
		onNone: () => [],
		onSome: (reason) => reason.split("; ").filter((part) => !levelReasons.includes(part)),
	})

	return Option.some([level, ...others].join("; "))
}

// A supply's notes can run to several lines, and only the first one fits as where to buy.
export const whereFromNote = (note: Option.Option<string>): Option.Option<string> =>
	note.pipe(
		Option.map((text) => (text.split("\n")[0] ?? "").trim().slice(0, 200).trim()),
		Option.filter((line) => line !== ""),
	)
