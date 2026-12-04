import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { confirmText, leavesNothing, objectLabels } from "@/features/now/skip-objects-wording"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { canRetry, failureText } from "@/models/failure"
import type { ObjectIds } from "@/models/printer-command"
import { failureOfError } from "@/services/api/api-failure"
import { getPlateObjectsQueryOptions } from "@/services/api/printer/get-plate-objects-query-options"

interface SkipObjectsSheetProps {
	onSkip: (objectIds: ObjectIds) => void
	onClose: () => void
}

// Lists the printing plate's objects from spooled's copy of its sliced file and asks once before skipping, because a skip cannot be undone.
export function SkipObjectsSheet(props: SkipObjectsSheetProps) {
	const objects = useQuery(getPlateObjectsQueryOptions())
	const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set())
	const [asking, setAsking] = useState(false)

	if (objects.isPending) return <p className="text-sm text-muted-foreground">Reading the plate…</p>

	if (objects.isError) {
		const failure = failureOfError(objects.error)

		return (
			<div role="alert" className="flex flex-col items-start gap-1 text-sm">
				<p className="font-medium">{failureText(failure)}</p>
				{failure.fix !== undefined && <p className="text-muted-foreground">{failure.fix}</p>}
				<div className="flex gap-2">
					{canRetry(failure) && (
						<Button size="sm" variant="outline" onClick={() => objects.refetch()}>
							Try again
						</Button>
					)}
					<Button size="sm" variant="outline" onClick={props.onClose}>
						Close
					</Button>
				</div>
			</div>
		)
	}

	const plate = objects.data
	const labels = objectLabels(plate.objects)
	const picked = plate.objects.filter((object) => chosen.has(object.id))
	const [first, ...rest] = picked.map((object) => object.id)
	const stops = chosen.size > 0 && leavesNothing(plate.objects, chosen)
	const toggle = (id: number) => {
		const next = new Set(chosen)

		if (next.has(id)) next.delete(id)
		else next.add(id)

		setChosen(next)
		setAsking(false)
	}

	return (
		<section aria-label="Skip objects" className="flex flex-col gap-3 rounded-lg border p-3">
			<p className="text-sm font-medium">
				Skip objects of {plate.plate}, plate {plate.plateNumber}
			</p>
			{plate.picture !== undefined && (
				<img
					src={plate.picture}
					alt={`Top view of plate ${plate.plateNumber}`}
					className="w-full max-w-xs rounded-md border bg-plate-ground"
				/>
			)}
			{plate.objects.length < 2 ? (
				<p className="text-sm text-muted-foreground">
					The plate has one object. Stop the print instead.
				</p>
			) : (
				<ul className="flex flex-col gap-2">
					{plate.objects.map((object) => (
						<li key={object.id}>
							{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
							<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
								<Checkbox
									checked={object.skipped || chosen.has(object.id)}
									disabled={object.skipped}
									onCheckedChange={() => toggle(object.id)}
								/>
								<span className={object.skipped ? "text-muted-foreground line-through" : ""}>
									{labels.get(object.id)}
								</span>
								{object.skipped && <span className="text-xs text-muted-foreground">skipped</span>}
							</label>
						</li>
					))}
				</ul>
			)}
			{stops && (
				<p role="alert" className="text-sm font-medium text-late">
					This stops the print: no object would be left. Use Stop instead.
				</p>
			)}
			{asking && first !== undefined && !stops ? (
				<div role="alertdialog" aria-label="Confirm the skip" className="flex flex-col gap-2">
					<p className="text-sm">
						{confirmText(picked.map((object) => labels.get(object.id) ?? object.name))}
					</p>
					<div className="flex gap-2">
						<Button onClick={() => setAsking(false)}>Keep printing them</Button>
						<Button variant="destructive" onClick={() => props.onSkip([first, ...rest])}>
							Skip
						</Button>
					</div>
				</div>
			) : (
				<div className="flex gap-2">
					<Button
						variant="destructive"
						disabled={first === undefined || stops}
						onClick={() => setAsking(true)}
					>
						{picked.length === 1 ? "Skip 1 object" : `Skip ${picked.length} objects`}
					</Button>
					<Button variant="outline" onClick={props.onClose}>
						Close
					</Button>
				</div>
			)}
		</section>
	)
}
