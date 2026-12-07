import { Data, Option } from "effect"
import { type AxElement, findButton, parseAxTree } from "../models/ax-element"

// Studio's StatusPanel gives the skip button no label, only this tooltip. After a skip its label becomes the count, such as "(2)". Linux exposes it as a panel with that description and no action.
export const skipButtonLabel = "Parts Skip"

// PartSkipDialog and the PartSkipConfirmDialog it opens share this title.
export const skipDialogTitle = "Skip Objects"

const loadingText = "Loading ..."
const loadFailedText = /^Load skipping objects information failed/u
const selectedText = /^\/(\d+) Selected$/u
const selectAllText = "Select All"

// One object of the dialog's list: its tick box, then its name from the sliced file.
export type SkipRow = {
	readonly name: string
	readonly toggle: AxElement
	// Studio ticks and disables an object the printer already skipped.
	readonly disabled: boolean
}

export type SkipDialog = Data.TaggedEnum<{
	Loading: object
	LoadFailed: { readonly text: string }
	Listed: {
		readonly rows: ReadonlyArray<SkipRow>
		// The green count before "/N Selected", None when it cannot be read.
		readonly selected: Option.Option<number>
		readonly skip: AxElement
	}
	// None of the three. Also a window's first moment before AT-SPI fills it, so final only when loadWait ends.
	Unrecognised: { readonly texts: ReadonlyArray<string> }
}>
export const SkipDialog = Data.taggedEnum<SkipDialog>()

const isToggle = (element: AxElement) =>
	(element.role === "AXCheckBox" || element.role === "AXButton") && Option.isSome(element.index)

const textOf = (element: AxElement) =>
	element.role === "AXStaticText" ? Option.getOrUndefined(element.value) : undefined

// Each row is an unlabelled tick box followed by a text with the object's name. Select All has the same shape and is left out.
const rowsOf = (elements: ReadonlyArray<AxElement>): ReadonlyArray<SkipRow> =>
	elements.flatMap((element, index) => {
		const label = elements[index + 1]
		const name = label === undefined ? undefined : textOf(label)

		if (!isToggle(element) || name === undefined || name === selectAllText) return []

		return [{ name, toggle: element, disabled: element.disabled }]
	})

const selectedOf = (elements: ReadonlyArray<AxElement>) =>
	Option.fromNullishOr(
		elements.findIndex((element) => selectedText.test(textOf(element) ?? "")),
	).pipe(
		Option.filter((index) => index > 0),
		Option.flatMap((index) => Option.fromNullishOr(elements[index - 1])),
		Option.flatMap((count) => Option.fromNullishOr(textOf(count))),
		Option.map(Number),
		Option.filter(Number.isInteger),
	)

// Reads the Skip Objects dialog from its accessibility tree. It is loading only while it says so.
export const readSkipDialog = (tree: string): SkipDialog => {
	const elements = parseAxTree(tree)
	const failed = elements
		.map(textOf)
		.find((text) => text !== undefined && loadFailedText.test(text))

	if (failed !== undefined) return SkipDialog.LoadFailed({ text: failed })

	const skip = findButton(elements, "Skip")
	const loading = elements.some((element) => textOf(element) === loadingText)

	if (loading) return SkipDialog.Loading()

	if (Option.isNone(skip))
		return SkipDialog.Unrecognised({
			texts: elements.flatMap((element) => Option.toArray(Option.fromNullishOr(textOf(element)))),
		})

	return SkipDialog.Listed({
		rows: rowsOf(elements),
		selected: selectedOf(elements),
		skip: skip.value,
	})
}

export type Confirmation = Data.TaggedEnum<{
	Skipping: { readonly continueButton: AxElement }
	// Anything but "Skipping N objects.", such as "Skipping all objects.", which would make Studio stop the print.
	Unexpected: { readonly text: string }
}>
export const Confirmation = Data.taggedEnum<Confirmation>()

// Studio writes "Skipping %d objects." for any count, one included.
export const confirmationOf = (elements: ReadonlyArray<AxElement>, count: number): Confirmation => {
	const texts = elements.flatMap((element) => Option.toArray(Option.fromNullishOr(textOf(element))))
	const button = findButton(elements, "Continue")

	if (Option.isSome(button) && texts.some((text) => text.trim() === `Skipping ${count} objects.`))
		return Confirmation.Skipping({ continueButton: button.value })

	return Confirmation.Unexpected({ text: texts.join(" ") })
}
