import { useSuspenseQuery } from "@tanstack/react-query"
import { groupExpenses, totalPaidYen } from "@/features/money/expense-groups"
import { Panel } from "@/features/shared/components/panel"
import { formatDate, formatYen } from "@/lib/format"
import { getExpensesInYearQueryOptions } from "@/services/api/expense/get-expenses-in-year-query-options"

interface ExpensePanelProps {
	year: number
}

export function ExpensePanel(props: ExpensePanelProps) {
	const { data: expenses } = useSuspenseQuery(getExpensesInYearQueryOptions(props.year))
	const groups = groupExpenses(expenses)

	return (
		<Panel title={`Expenses ${props.year}`} aside={`${formatYen(totalPaidYen(expenses))} paid`}>
			<p className="text-xs text-muted-foreground">
				Totals are money paid, so equipment spread over years counts in full. The year report counts
				only each year's share of it, as depreciation.
			</p>
			{groups.length === 0 && (
				<p className="text-sm text-muted-foreground">No expenses in this year.</p>
			)}
			<div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
				{groups.map((group) => (
					<section key={group.category} className="min-w-0 tile px-4 py-2">
						<h3 className="flex items-baseline justify-between gap-3 border-b pb-1 type-heading">
							<span className="">{group.label}</span>
							<span>{formatYen(group.paidYen)}</span>
						</h3>
						<ul className="divide-y">
							{group.expenses.map((expense) => (
								<li
									key={expense.id}
									className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 py-1.5 text-sm"
								>
									<time dateTime={expense.spentOn} className="whitespace-nowrap">
										{formatDate(expense.spentOn)}
									</time>
									<div className="wrap-anywhere">
										<p>{expense.description}</p>
										{expense.vendor && (
											<p className="text-xs text-muted-foreground">{expense.vendor}</p>
										)}
										{expense.depreciationYears && (
											<p className="text-xs text-muted-foreground">
												spread over {expense.depreciationYears}{" "}
												{expense.depreciationYears === 1 ? "year" : "years"}
											</p>
										)}
									</div>
									<span className="font-medium whitespace-nowrap">
										{formatYen(expense.amountYen)}
									</span>
								</li>
							))}
						</ul>
					</section>
				))}
			</div>
		</Panel>
	)
}
