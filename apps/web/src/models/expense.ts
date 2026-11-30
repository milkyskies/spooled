import { Data } from "effect"
import type { ExpenseEncoded } from "@/services/api/_generated/spooled"

export type ExpenseCategory =
	| "equipment"
	| "tools"
	| "parts"
	| "supplies"
	| "packaging"
	| "filament_other"
	| "shipping_supplies"
	| "fees"
	| "other"

export class Expense extends Data.Class<{
	readonly id: string
	readonly spentOn: string
	readonly category: ExpenseCategory
	readonly description: string
	readonly vendor: string | undefined
	readonly amountYen: number
	readonly depreciationYears: number | undefined
}> {
	static fromApi(dto: ExpenseEncoded): Expense {
		return new Expense({
			id: dto.id,
			spentOn: dto.spentOn,
			category: dto.category,
			description: dto.description,
			vendor: dto.vendor ?? undefined,
			amountYen: dto.amountYen,
			depreciationYears: dto.depreciationYears ?? undefined,
		})
	}
}
