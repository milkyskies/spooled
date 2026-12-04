import { Option } from "effect"

// One line of cua-driver's tree_markdown. Only elements with an index can be pressed.
export type AxElement = {
	readonly index: Option.Option<number>
	readonly role: string
	readonly title: Option.Option<string>
	readonly help: Option.Option<string>
	// The text after "=", such as the words of an AXStaticText.
	readonly value: Option.Option<string>
	readonly disabled: boolean
}

const elementLine = /^\s*- (?:\[(\d+)\] )?(AX[A-Za-z]+)(?: "([^"]*)")?(.*)$/u
// Studio's help text can quote a button's label, so the help runs to the last quote before the line's flags.
const helpAttribute = / help="(.*?)"(?=\s+(?:DISABLED|actions=)|\s*$)/u
const valueAttribute = /^ = "([^"]*)"/u

export const parseAxTree = (treeMarkdown: string): ReadonlyArray<AxElement> =>
	treeMarkdown.split("\n").flatMap((line) => {
		const match = elementLine.exec(line)

		if (match === null) return []

		const [, index, role = "", title, rest = ""] = match

		return [
			{
				index: Option.fromNullishOr(index).pipe(Option.map(Number)),
				role,
				title: Option.fromNullishOr(title),
				help: Option.fromNullishOr(helpAttribute.exec(rest)?.[1]),
				value: Option.fromNullishOr(valueAttribute.exec(rest)?.[1]),
				disabled: /\bDISABLED\b/u.test(rest),
			},
		]
	})

const sameLabel = (text: Option.Option<string>, label: string) =>
	Option.exists(text, (value) => value.trim().toLowerCase() === label.toLowerCase())

// Studio labels some buttons only by their tooltip, so a label matches either the title or the help text.
export const findButton = (elements: ReadonlyArray<AxElement>, label: string) =>
	Option.fromNullishOr(
		elements.find(
			(element) =>
				element.role === "AXButton" &&
				Option.isSome(element.index) &&
				(sameLabel(element.title, label) || sameLabel(element.help, label)),
		),
	)
