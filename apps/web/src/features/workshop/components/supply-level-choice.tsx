import { ChoiceButton } from "@/features/shared/components/choice-button"
import { problemText } from "@/features/shared/problem-text"
import { levelMarks } from "@/features/workshop/level-mark"
import { levelLabels } from "@/features/workshop/workshop-groups"
import { cn } from "@/lib/utils"
import type { SupplyLevel, WorkshopItem } from "@/models/workshop-item"
import { useSetSupplyLevel } from "@/services/api/workshop-item/use-set-supply-level"

interface SupplyLevelChoiceProps {
	item: WorkshopItem
	className?: string
	onFailed: (item: WorkshopItem) => void
}

const levels = ["have", "low", "out"] as const

const pressedClasses: Record<SupplyLevel, string> = {
	have: "border-input bg-transparent text-foreground hover:bg-transparent hover:text-foreground",
	low: `${levelMarks.low} hover:bg-late/15 hover:text-foreground`,
	out: `${levelMarks.out} hover:bg-late hover:text-background`,
}

export function SupplyLevelChoice(props: SupplyLevelChoiceProps) {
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
		<div className={cn("flex flex-col", props.className)}>
			<fieldset className="grid grid-cols-3">
				<legend className="sr-only">How much {props.item.name} is left</legend>
				{levels.map((level) => (
					<ChoiceButton
						key={level}
						pressed={props.item.level === level}
						pressedClassName={pressedClasses[level]}
						onClick={() => choose(level)}
					>
						{levelLabels[level]}
					</ChoiceButton>
				))}
			</fieldset>
			{setLevel.isError && (
				<p role="alert" className="py-1 text-sm font-medium text-late">
					{problemText("The level did not change", setLevel.error)}
				</p>
			)}
		</div>
	)
}
