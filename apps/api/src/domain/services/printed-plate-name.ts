import { Option } from "effect"

// The plate name a report's subtask name means. The plate column holds a trimmed name of at most 200 characters.
export const printedPlateName = (subtaskName: Option.Option<string>) =>
	Option.map(subtaskName, (name) => name.trim().slice(0, 200).trim()).pipe(
		Option.filter((name) => name.length > 0),
	)
