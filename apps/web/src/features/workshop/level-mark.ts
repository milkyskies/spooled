import type { SupplyLevel } from "@/models/workshop-item"

export const levelMarks: Record<Exclude<SupplyLevel, "have">, string> = {
	low: "border-2 border-late bg-late/15 text-foreground",
	out: "border-2 border-late bg-late text-background",
}
