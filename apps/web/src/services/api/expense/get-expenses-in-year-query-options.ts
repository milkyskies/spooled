import { queryOptions } from "@tanstack/react-query"
import { Expense } from "@/models/expense"
import { expensesListExpenses } from "@/services/api/_generated/spooled"
import { expenseKeys } from "./expense-keys"

// The day an expense was spent is already a day in Japan, so the year needs no timezone.
export const getExpensesInYearQueryOptions = (year: number) =>
	queryOptions({
		queryKey: expenseKeys.year(year),
		queryFn: async () => {
			const response = await expensesListExpenses({
				spentFrom: `${year}-01-01`,
				spentBefore: `${year + 1}-01-01`,
			})

			return response.data.map(Expense.fromApi)
		},
	})
