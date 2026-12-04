import type { Design, DesignStatus } from "@/models/design"

export const statusLabels: Record<DesignStatus, string> = {
	idea: "Idea",
	drafting: "Drafting",
	modelled: "Modelled",
	printed: "Printed",
	selling: "Selling",
	retired: "Retired",
}

export const lifecycle = ["idea", "drafting", "modelled", "printed", "selling", "retired"] as const

export const boardOrder: ReadonlyArray<DesignStatus> = [
	"drafting",
	"modelled",
	"printed",
	"idea",
	"selling",
	"retired",
]

const byStatusThenOpenTaskThenName = (first: Design, second: Design) =>
	boardOrder.indexOf(first.status) - boardOrder.indexOf(second.status) ||
	Number(second.firstOpenTask !== undefined) - Number(first.firstOpenTask !== undefined) ||
	first.name.localeCompare(second.name)

export const arrangeDesigns = (designs: ReadonlyArray<Design>) => {
	const ordered = designs.toSorted(byStatusThenOpenTaskThenName)

	return {
		current: ordered.filter((design) => design.status !== "retired"),
		retired: ordered.filter((design) => design.status === "retired"),
	}
}
