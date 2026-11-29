import { DateTime, Option } from "effect"
import type { OrderRecord } from "../models/order"
import { CalendarDate } from "../models/values"
import { japanDate } from "./japan-date"

const daysAfter = (day: CalendarDate, days: number): CalendarDate =>
	CalendarDate.make(DateTime.formatIsoDateUtc(DateTime.add(DateTime.makeUnsafe(day), { days })))

// The day an order must ship: the date set on it, or else the earliest date its items' listings promise.
export const shipByOf = ({
	shipBy,
	orderedAt,
	items,
}: Pick<OrderRecord, "shipBy" | "orderedAt" | "items">): Option.Option<CalendarDate> =>
	Option.orElse(shipBy, () => {
		const promised = items.flatMap((item) => Option.toArray(item.shipWithinDays))

		if (promised.length === 0) return Option.none()

		return Option.some(daysAfter(japanDate(orderedAt), Math.min(...promised)))
	})
