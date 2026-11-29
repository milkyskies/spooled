import { DateTime } from "effect"
import { CalendarDate } from "../models/values"

// The business and its marketplaces keep Japanese days, and Japan has no daylight saving time.
export const japanDate = (moment: Date): CalendarDate =>
	CalendarDate.make(
		DateTime.formatIsoDateUtc(DateTime.add(DateTime.fromDateUnsafe(moment), { hours: 9 })),
	)
