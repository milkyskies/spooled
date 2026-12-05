import { Plus } from "lucide-react"
import { type FormEvent, useId, useState } from "react"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import { cn } from "@/lib/utils"
import { useAddShoppingItem } from "@/services/api/shopping/use-add-shopping-item"

interface QuickAddProps {
	wheres: ReadonlyArray<string>
	className?: string
}

const blank = { name: "", count: "1", reason: "", where: "" }

// The count field holds text while typed, so a cleared field reads as one instead of refusing the add.
const countOf = (text: string) => {
	const count = Number.parseInt(text, 10)

	return Number.isFinite(count) && count > 0 ? count : 1
}

export function QuickAdd(props: QuickAddProps) {
	const [draft, setDraft] = useState(blank)
	const add = useAddShoppingItem()
	const wheresId = useId()

	const complete = draft.name.trim() !== "" && draft.where.trim() !== ""

	const submit = (event: FormEvent) => {
		event.preventDefault()

		if (!complete) return

		add.mutate(
			{
				name: draft.name.trim(),
				count: countOf(draft.count),
				reason: draft.reason.trim() === "" ? null : draft.reason.trim(),
				where: draft.where.trim(),
			},
			// The where stays, because the next thing added is often for the same shop.
			{ onSuccess: () => setDraft({ ...blank, where: draft.where }) },
		)
	}

	const change = (field: keyof typeof blank) => (value: string) =>
		setDraft((current) => ({ ...current, [field]: value }))

	return (
		<form
			aria-label="Add to the shopping list"
			className={cn("flex flex-col gap-2", props.className)}
			onSubmit={submit}
		>
			<div className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-2 md:grid-cols-[minmax(0,2fr)_4.5rem_minmax(0,3fr)_minmax(0,2fr)_auto]">
				<Input
					aria-label="What"
					placeholder="What to buy"
					autoComplete="off"
					maxLength={200}
					value={draft.name}
					onChange={(event) => change("name")(event.target.value)}
					className="lg:h-9"
				/>
				<Input
					aria-label="How many"
					type="number"
					inputMode="numeric"
					min={1}
					max={9999}
					value={draft.count}
					onChange={(event) => change("count")(event.target.value)}
					className="lg:h-9"
				/>
				<Input
					aria-label="Why"
					placeholder="Why, in one line"
					autoComplete="off"
					maxLength={200}
					value={draft.reason}
					onChange={(event) => change("reason")(event.target.value)}
					className="col-span-2 md:col-span-1 lg:h-9"
				/>
				<Input
					aria-label="Where to buy"
					placeholder="Where, such as 100-yen shop"
					autoComplete="off"
					list={wheresId}
					maxLength={200}
					value={draft.where}
					onChange={(event) => change("where")(event.target.value)}
					className="col-span-2 md:col-span-1 lg:h-9"
				/>
				<datalist id={wheresId}>
					{props.wheres.map((where) => (
						<option key={where} value={where} />
					))}
				</datalist>
				<Button
					type="submit"
					disabled={!complete || add.isPending}
					className="col-span-2 md:col-span-1 lg:h-9"
				>
					<Plus aria-hidden />
					Add
				</Button>
			</div>
			{add.isError && (
				<p role="alert" className="text-sm text-destructive">
					{problemText("The item was not added", add.error)}
				</p>
			)}
		</form>
	)
}
