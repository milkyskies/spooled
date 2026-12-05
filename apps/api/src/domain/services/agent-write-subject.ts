import { Array as Arr, Option, Predicate } from "effect"
import type { AgentWriteSubjectKind } from "../models/agent-write"

export type AgentWriteSubject = {
	readonly kind: AgentWriteSubjectKind
	readonly ref: string
}

// Fields that name another record, in order of preference. The first one a call sends wins.
const namedFields: ReadonlyArray<readonly [field: string, kind: AgentWriteSubjectKind]> = [
	["printJobId", "printJob"],
	["listingId", "listing"],
	["orderId", "order"],
	["plateId", "plate"],
	["spoolId", "spool"],
	["taskId", "task"],
	["workshopItemId", "workshopItem"],
	["expenseId", "expense"],
	["newSku", "product"],
	["newSlug", "design"],
	["productSku", "product"],
	["designSlug", "design"],
	["filamentKey", "filament"],
	["sku", "product"],
	["slug", "design"],
]

// A tool that changes a record by its own id has no field that says which kind of record the id is, so the tool's name does.
const kindsInToolNames: ReadonlyArray<readonly [word: string, kind: AgentWriteSubjectKind]> = [
	["PrintJob", "printJob"],
	["Listing", "listing"],
	["Order", "order"],
	["Plate", "plate"],
	["Spool", "spool"],
	["Task", "task"],
	["WorkshopItem", "workshopItem"],
	["Expense", "expense"],
	["ShoppingItem", "shoppingItem"],
	["MarkBought", "shoppingItem"],
]

const refOf = (payload: object, field: string): Option.Option<string> => {
	const value: unknown = Reflect.get(payload, field)

	return Predicate.isString(value) && value !== "" ? Option.some(value) : Option.none()
}

export const subjectOfCall = (tool: string, payload: unknown): Option.Option<AgentWriteSubject> => {
	if (!Predicate.isObject(payload)) return Option.none()

	const named = Arr.findFirst(namedFields, ([field]) => Option.isSome(refOf(payload, field)))

	if (Option.isSome(named)) {
		const [field, kind] = named.value

		return refOf(payload, field).pipe(Option.map((ref) => ({ kind, ref })))
	}

	return Option.all({
		kind: Arr.findFirst(kindsInToolNames, ([word]) => tool.includes(word)).pipe(
			Option.map(([, kind]) => kind),
		),
		ref: refOf(payload, "id"),
	})
}
