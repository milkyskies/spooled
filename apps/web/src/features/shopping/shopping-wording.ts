import { format, isSameYear } from "date-fns"
import type { ShoppingItem } from "@/models/shopping-item"

export const whenWording = (moment: Date, now: Date) =>
	isSameYear(moment, now) ? format(moment, "d MMM") : format(moment, "d MMM yyyy")

export const nameWithCount = (item: ShoppingItem) =>
	item.count === 1 ? item.name : `${item.name} ×${item.count}`

export const settledWording = (item: ShoppingItem) =>
	item.state === "dropped" ? "Dropped" : "Bought"
