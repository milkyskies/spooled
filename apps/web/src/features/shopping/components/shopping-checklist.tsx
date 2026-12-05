import { Circle } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { type WhereGroup, whereLabel } from "@/features/shopping/shopping-groups"
import { nameWithCount } from "@/features/shopping/shopping-wording"
import { ShoppingItem } from "@/models/shopping-item"
import { useSettleShoppingItem } from "@/services/api/shopping/use-settle-shopping-item"

interface ShoppingChecklistProps {
	groups: ReadonlyArray<WhereGroup>
}

// Long enough to notice a wrong tap with the phone in one hand, short enough that the bar is gone before the next item.
const undoMs = 6000

interface ChecklistRowProps {
	item: ShoppingItem
	onBuy: () => void
}

function ChecklistRow(props: ChecklistRowProps) {
	const { item } = props
	const detail = [item.reason, item.designName].filter((part) => part !== undefined).join(" · ")

	return (
		<li className="border-b">
			<button
				type="button"
				aria-label={`Mark ${item.name} bought`}
				className="flex min-h-16 w-full items-center gap-4 py-2 pr-2 text-left active:bg-muted"
				onClick={props.onBuy}
			>
				<Circle aria-hidden className="size-8 shrink-0 text-muted-foreground" strokeWidth={1.5} />
				<span className="min-w-0 flex-1">
					<span className="block text-base font-medium wrap-anywhere">{nameWithCount(item)}</span>
					{detail !== "" && (
						<span className="block text-sm text-muted-foreground wrap-anywhere">{detail}</span>
					)}
				</span>
			</button>
		</li>
	)
}

export function ShoppingChecklist(props: ShoppingChecklistProps) {
	const buy = useSettleShoppingItem({ optimistic: true })
	const putBack = useSettleShoppingItem({ optimistic: true })
	const [justBought, setJustBought] = useState<ShoppingItem | undefined>()
	const bought = useRef<Promise<unknown>>(Promise.resolve())

	useEffect(() => {
		if (justBought === undefined) return

		const timer = setTimeout(() => setJustBought(undefined), undoMs)

		return () => clearTimeout(timer)
	}, [justBought])

	const markBought = (item: ShoppingItem) => {
		bought.current = buy.mutateAsync({ item, to: "bought" }).catch(() => undefined)
		setJustBought(item)
	}

	// The undo waits for the mark to land, so the put back is never overtaken by the bought it undoes.
	const undo = async () => {
		if (justBought === undefined) return

		const item = new ShoppingItem({ ...justBought, state: "bought" })

		setJustBought(undefined)
		await bought.current
		putBack.mutate({ item, to: "needed" })
	}

	const failure = buy.isError
		? problemText("The item was not marked bought", buy.error)
		: putBack.isError
			? problemText("The item was not put back", putBack.error)
			: undefined

	return (
		<div className="flex flex-col gap-5 pb-24">
			{props.groups.length === 0 && (
				<p className="py-6 text-sm text-muted-foreground">Nothing to buy.</p>
			)}
			{props.groups.map((group) => (
				<section key={group.key} aria-label={whereLabel(group)} className="flex flex-col">
					<h2 className="flex items-baseline justify-between border-b pb-1 type-heading">
						{whereLabel(group)}
						<span className="text-xs font-normal text-muted-foreground">{group.items.length}</span>
					</h2>
					<ul>
						{group.items.map((item) => (
							<ChecklistRow key={item.id} item={item} onBuy={() => markBought(item)} />
						))}
					</ul>
				</section>
			))}
			{failure && (
				<p role="alert" className="text-sm text-destructive">
					{failure}
				</p>
			)}
			{justBought && (
				<div
					role="status"
					className="fixed inset-x-4 bottom-4 z-30 flex items-center gap-3 rounded-lg bg-foreground py-2 pr-2 pl-4 text-background shadow-lg"
				>
					<p className="min-w-0 flex-1 truncate text-sm">Bought {nameWithCount(justBought)}</p>
					<Button
						variant="secondary"
						className="h-12 min-w-24 text-base"
						onClick={() => void undo()}
					>
						Undo
					</Button>
				</div>
			)}
		</div>
	)
}
