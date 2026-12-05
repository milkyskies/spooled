import { X } from "lucide-react"
import { useId, useState } from "react"
import { changesOf, draftOf, draftProblem, type ExpenseDraft } from "@/features/money/expense-draft"
import { categoryLabels } from "@/features/money/expense-groups"
import { asCategory, expenseCategories } from "@/features/money/money-search"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { Sheet } from "@/features/shared/components/sheet"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { formatYen } from "@/lib/format"
import type { Expense } from "@/models/expense"
import { useUpdateExpense } from "@/services/api/expense/use-update-expense"

interface ExpenseDetailProps {
	expense: Expense
	onClose: () => void
}

// The longest description the API takes.
const longestDescription = 200

function Title(props: { expense: Expense }) {
	return (
		<div className="flex min-w-0 flex-col">
			<h2 className="type-heading wrap-break-word">{props.expense.description}</h2>
			<p className="text-sm text-muted-foreground tabular-nums">
				{formatYen(props.expense.amountYen)}
			</p>
		</div>
	)
}

function ExpenseForm(props: { expense: Expense }) {
	const id = useId()
	const [draft, setDraft] = useState(() => draftOf(props.expense))
	const update = useUpdateExpense()

	const edit = (field: keyof ExpenseDraft) => (value: string) =>
		setDraft((typed) => ({ ...typed, [field]: value }))

	const problem = draftProblem(draft)
	const change = changesOf(props.expense, draft)
	const pending = update.isPending

	const save = () => {
		if (change === undefined) return

		update.mutate({ id: props.expense.id, change })
	}

	return (
		<form
			className="flex flex-col gap-3 p-3"
			onSubmit={(event) => {
				event.preventDefault()
				save()
			}}
		>
			<Field>
				<FieldLabel htmlFor={`${id}-description`}>Item</FieldLabel>
				<Input
					id={`${id}-description`}
					autoComplete="off"
					maxLength={longestDescription}
					value={draft.description}
					readOnly={pending}
					onChange={(event) => edit("description")(event.target.value)}
				/>
			</Field>
			<div className="grid grid-cols-2 gap-3">
				<Field>
					<FieldLabel htmlFor={`${id}-date`}>Date</FieldLabel>
					<Input
						id={`${id}-date`}
						type="date"
						value={draft.spentOn}
						readOnly={pending}
						onChange={(event) => edit("spentOn")(event.target.value)}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-amount`}>Amount (yen)</FieldLabel>
					<Input
						id={`${id}-amount`}
						inputMode="numeric"
						autoComplete="off"
						value={draft.amountYen}
						readOnly={pending}
						onChange={(event) => edit("amountYen")(event.target.value)}
					/>
				</Field>
			</div>
			<Field>
				<FieldLabel htmlFor={`${id}-category`}>Category</FieldLabel>
				<NativeSelect
					id={`${id}-category`}
					className="w-full"
					disabled={pending}
					value={draft.category}
					onChange={(event) => {
						const category = asCategory(event.target.value)

						if (category) setDraft((typed) => ({ ...typed, category }))
					}}
				>
					{expenseCategories.map((category) => (
						<NativeSelectOption key={category} value={category}>
							{categoryLabels[category]}
						</NativeSelectOption>
					))}
				</NativeSelect>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-shop`}>Shop</FieldLabel>
				<Input
					id={`${id}-shop`}
					autoComplete="off"
					value={draft.vendor}
					readOnly={pending}
					onChange={(event) => edit("vendor")(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-years`}>Spread over years</FieldLabel>
				<Input
					id={`${id}-years`}
					inputMode="numeric"
					autoComplete="off"
					value={draft.depreciationYears}
					readOnly={pending}
					onChange={(event) => edit("depreciationYears")(event.target.value)}
				/>
				<FieldDescription>
					For equipment that lasts. The year report counts one share of it each year. Empty counts
					it all in the year it was bought.
				</FieldDescription>
			</Field>
			{problem && <p className="text-sm text-late">{problem}</p>}
			{update.isError && (
				<FieldError>{problemText("The expense was not saved", update.error)}</FieldError>
			)}
			<div className="flex items-center gap-2">
				<Button type="submit" disabled={problem !== undefined || change === undefined || pending}>
					Save
				</Button>
				<Button
					type="button"
					variant="ghost"
					disabled={change === undefined || pending}
					onClick={() => setDraft(draftOf(props.expense))}
				>
					Undo changes
				</Button>
				{update.isSuccess && change === undefined && (
					<p role="status" className="text-sm text-muted-foreground">
						Saved
					</p>
				)}
			</div>
		</form>
	)
}

// The selected expense beside the table, ready to edit.
export function ExpenseDetail(props: ExpenseDetailProps) {
	return (
		<DetailPanel label="Expense" title={<Title expense={props.expense} />} onClose={props.onClose}>
			<ExpenseForm expense={props.expense} />
		</DetailPanel>
	)
}

// The same form on a phone, where no column is free beside the list.
export function ExpenseSheet(props: ExpenseDetailProps) {
	return (
		<Sheet label="Expense">
			<div className="flex items-start gap-2">
				<div className="min-w-0 flex-1">
					<Title expense={props.expense} />
				</div>
				<Button variant="ghost" size="icon-lg" aria-label="Close" onClick={props.onClose}>
					<X aria-hidden />
				</Button>
			</div>
			<ExpenseForm expense={props.expense} />
		</Sheet>
	)
}
