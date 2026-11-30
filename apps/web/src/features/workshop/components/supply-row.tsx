import { Check } from "lucide-react"
import { Button } from "@/features/shared/ui/button"
import { ItemText } from "@/features/workshop/components/item-text"
import { levelLabels } from "@/features/workshop/workshop-groups"
import { cn } from "@/lib/utils"
import type { SupplyLevel, WorkshopItem } from "@/models/workshop-item"
import { useSetSupplyLevel } from "@/services/api/workshop-item/use-set-supply-level"

interface SupplyRowProps {
	item: WorkshopItem
	onFailed: (item: WorkshopItem) => void
}

const levels = ["have", "low", "out"] as const

const pressedClass: Record<SupplyLevel, string> = {
	have: "border-2 border-ticket-foreground/60 text-ticket-foreground",
	low: "bg-foreground text-background hover:bg-foreground hover:text-background",
	out: "bg-late text-background hover:bg-late hover:text-background",
}

export function SupplyRow(props: SupplyRowProps) {
	const setLevel = useSetSupplyLevel({
		optimistic: true,
		onError: () => props.onFailed(props.item),
	})

	const choose = (level: SupplyLevel) => {
		// A second tap waits for the first answer, because two requests for one supply could arrive in either order.
		if (setLevel.isPending || level === props.item.level) return

		setLevel.mutate({ id: props.item.id, level })
	}

	return (
		<li className="break-inside-avoid border-b border-dashed border-ticket-foreground/25 py-0.5">
			<div className="grid items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_auto]">
				<ItemText item={props.item} />
				<fieldset className="grid grid-cols-3 sm:w-48">
					<legend className="sr-only">How much {props.item.name} is left</legend>
					{levels.map((level) => {
						const pressed = props.item.level === level

						return (
							<Button
								key={level}
								variant="ghost"
								aria-pressed={pressed}
								className={cn(
									"relative gap-1 rounded-none px-1 focus-visible:z-10 font-heading text-lg font-semibold uppercase text-ticket-foreground/70",
									pressed && ["font-bold", pressedClass[level]],
								)}
								onClick={() => choose(level)}
							>
								{pressed && <Check aria-hidden strokeWidth={3} />}
								{levelLabels[level]}
							</Button>
						)
					})}
				</fieldset>
			</div>
			{setLevel.isError && (
				<p role="alert" className="pb-1 text-sm font-medium text-late">
					The level did not change. Try again.
				</p>
			)}
		</li>
	)
}
