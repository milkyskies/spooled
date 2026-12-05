import type { AgentWrite } from "@/models/agent-write"

// "UpdateListing" reads as "Update listing".
export const toolText = (tool: string) => {
	const words = tool.replace(/([a-z])([A-Z])/gu, "$1 $2").toLowerCase()

	return `${words.charAt(0).toUpperCase()}${words.slice(1)}`
}

const kindNames: Record<NonNullable<AgentWrite["subjectKind"]>, string> = {
	design: "design",
	product: "product",
	listing: "listing",
	order: "order",
	spool: "spool",
	plate: "plate",
	printJob: "print",
	task: "task",
	filament: "filament",
	workshopItem: "workshop item",
	expense: "expense",
	shoppingItem: "shopping item",
}

// An id is a long string nobody reads, so only the kind is shown for it.
const isId = (ref: string) => ref.length >= 32

export const subjectText = (write: AgentWrite) =>
	write.subjectKind === undefined || write.subjectRef === undefined
		? undefined
		: isId(write.subjectRef)
			? kindNames[write.subjectKind]
			: `${kindNames[write.subjectKind]} ${write.subjectRef}`

export const countText = (count: number) => (count === 1 ? "1 write" : `${count} writes`)
