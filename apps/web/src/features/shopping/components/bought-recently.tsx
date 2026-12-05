import { RotateCcw } from "lucide-react"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { nameWithCount, settledWording, whenWording } from "@/features/shopping/shopping-wording"
import type { ShoppingItem } from "@/models/shopping-item"
import { useSettleShoppingItem } from "@/services/api/shopping/use-settle-shopping-item"

interface BoughtRecentlyProps {
	items: ReadonlyArray<ShoppingItem>
}

export function BoughtRecently(props: BoughtRecentlyProps) {
	const putBack = useSettleShoppingItem({ optimistic: true })
	const now = new Date()

	if (props.items.length === 0) return null

	return (
		<details className="group flex flex-col gap-2">
			<summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 border-b text-sm font-medium lg:min-h-9">
				Bought recently
				<span className="text-xs font-normal text-muted-foreground">
					{props.items.length} in the last 14 days
				</span>
			</summary>
			<ul className="flex flex-col">
				{props.items.map((item) => (
					<li key={item.id} className="flex items-center gap-3 border-b py-1.5">
						<div className="min-w-0 flex-1">
							<p className="truncate text-sm text-muted-foreground line-through decoration-muted-foreground/60">
								{nameWithCount(item)}
							</p>
							<p className="truncate text-xs text-muted-foreground">
								{settledWording(item)}
								{item.settledAt && ` ${whenWording(item.settledAt, now)}`}
								{item.where && ` · ${item.where}`}
							</p>
						</div>
						<Button
							variant="ghost"
							className="lg:h-8"
							disabled={putBack.isPending}
							onClick={() => putBack.mutate({ item, to: "needed" })}
						>
							<RotateCcw aria-hidden />
							Put back
						</Button>
					</li>
				))}
			</ul>
			{putBack.isError && (
				<p role="alert" className="text-sm text-destructive">
					{problemText("The item was not put back", putBack.error)}
				</p>
			)}
		</details>
	)
}
