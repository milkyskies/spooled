import { Check } from "lucide-react"
import { useState } from "react"
import type { FittedItem, FittedView } from "@/features/now/fitted-wording"
import { AddPart } from "@/features/shared/components/add-part"
import { positionLabels } from "@/features/shared/printer-setup"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import { useSetFitted } from "@/services/api/fitted/use-set-fitted"

interface FittedRowProps {
	view: FittedView
}

interface ItemChoicesProps {
	items: ReadonlyArray<FittedItem>
	currentKey: string | undefined
	busy: boolean
	onChoose: (key: string) => void
}

function ItemChoices(props: ItemChoicesProps) {
	return (
		<>
			{props.items.map((item) => (
				<Button
					key={item.key}
					variant="outline"
					className="h-auto min-h-11 w-full justify-start py-1.5 text-left whitespace-normal"
					disabled={props.busy}
					onClick={() => props.onChoose(item.key)}
				>
					<span className="min-w-0 flex-1 wrap-anywhere">
						{item.name}
						<span className="block text-xs font-normal text-muted-foreground">{item.facts}</span>
					</span>
					{item.key === props.currentKey && <Check aria-label="Fitted now" />}
				</Button>
			))}
		</>
	)
}

const nothingText = (view: FittedView) => {
	if (view.asked) return "Which one is it?"

	return view.emptied ? "Empty" : "Not known"
}

export function FittedRow(props: FittedRowProps) {
	const view = props.view
	const label = positionLabels[view.position]
	const [changing, setChanging] = useState(false)
	const setFitted = useSetFitted()

	const choose = (key: string | undefined) =>
		setFitted.mutate({ position: view.position, key }, { onSuccess: () => setChanging(false) })

	return (
		<li className="flex flex-col gap-2 py-3">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 wrap-anywhere">
					<h3 className="type-heading">{label}</h3>
					<p
						className={cn(
							!view.item && !view.asked && "text-muted-foreground",
							(view.contradicted || view.asked) && "font-medium text-late",
						)}
					>
						{view.item?.name ?? nothingText(view)}
					</p>
					{view.item && <p className="text-sm text-muted-foreground">{view.item.facts}</p>}
					{view.reports && (
						<p className="text-xs text-muted-foreground">The printer reports {view.reports}.</p>
					)}
					{view.linked && <p className="text-xs text-muted-foreground">{view.linked}</p>}
				</div>
				<Button
					variant="outline"
					aria-expanded={changing}
					aria-label={`Change the ${label.toLowerCase()}`}
					onClick={() => setChanging(!changing)}
				>
					{changing ? "Close" : "Change"}
				</Button>
			</div>
			{view.mismatches.length > 0 && (
				<div
					className={cn("border-l-2 pl-3 text-sm", view.contradicted && "border-l-4 border-late")}
				>
					<p className="font-medium">
						{view.contradicted
							? "The printer says something else is fitted."
							: "The record does not agree with the printer."}
					</p>
					{view.mismatches.map((mismatch) => (
						<p key={mismatch}>{mismatch}</p>
					))}
				</div>
			)}
			{view.asked && !changing && (
				<div className="flex flex-col gap-2">
					<ItemChoices
						items={view.candidates}
						currentKey={undefined}
						busy={setFitted.isPending}
						onChoose={choose}
					/>
				</div>
			)}
			{changing && (
				<div className="flex flex-col gap-2">
					<ItemChoices
						items={view.choices}
						currentKey={view.item?.key}
						busy={setFitted.isPending}
						onChoose={choose}
					/>
					{(view.item || view.asked) && (
						<Button
							variant="outline"
							className="w-full justify-start"
							disabled={setFitted.isPending}
							onClick={() => choose(undefined)}
						>
							Nothing fitted
						</Button>
					)}
					<AddPart for={view.position} className="w-full justify-start" onCreated={choose} />
				</div>
			)}
			{setFitted.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The change was not saved", setFitted.error)}
				</p>
			)}
		</li>
	)
}
