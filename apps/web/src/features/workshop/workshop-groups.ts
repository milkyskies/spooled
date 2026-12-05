import type { SupplyLevel } from "@/models/workshop-item"

export const levelLabels: Record<SupplyLevel, string> = {
	have: "Have",
	low: "Low",
	out: "Out",
}
