import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { Expense } from "@/models/expense"
import {
	type ExpensesUpdateExpenseBody,
	expensesUpdateExpense,
} from "@/services/api/_generated/spooled"
import { reportKeys } from "@/services/api/report/report-keys"
import { expenseKeys } from "./expense-keys"

export interface UpdateExpenseVariables {
	readonly id: string
	readonly change: ExpensesUpdateExpenseBody
}

export const useUpdateExpense = createMutationHook<Expense, UpdateExpenseVariables>({
	mutationFn: async (variables) =>
		Expense.fromApi(await expensesUpdateExpense(variables.id, variables.change)),
	// Expenses and depreciation feed the year report and the all-time cash total.
	invalidateKeys: () => [expenseKeys.all, reportKeys.all],
})
