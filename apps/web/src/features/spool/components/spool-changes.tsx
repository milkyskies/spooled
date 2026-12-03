import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useId, useState } from "react"
import { momentText } from "@/features/prints/print-detail-wording"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import {
	kindText,
	readGrams,
	signedGrams,
	weighingText,
} from "@/features/spool/spool-change-wording"
import { formatGrams } from "@/lib/format"
import type { Spool } from "@/models/spool"
import type { SpoolChange } from "@/models/spool-change"
import { getSpoolChangesQueryOptions } from "@/services/api/spool/get-spool-changes-query-options"
import { useWeighSpool } from "@/services/api/spool/use-weigh-spool"

interface SpoolChangesProps {
	spool: Spool
}

interface ChangeRowProps {
	change: SpoolChange
}

function ChangeLines(props: ChangeRowProps) {
	const { change } = props

	return (
		<>
			<div className="flex items-baseline justify-between gap-3">
				<span className={change.printJobId === undefined ? "font-medium" : "font-medium underline"}>
					{kindText(change.kind)}
				</span>
				<span className="shrink-0 tabular-nums">{signedGrams(change.grams)}</span>
			</div>
			<div className="flex flex-wrap items-baseline justify-between gap-x-3 text-muted-foreground">
				<span>
					{momentText(change.at)}, by {change.actor}
				</span>
				<span className="tabular-nums">{formatGrams(change.leftGrams)} left</span>
			</div>
			{change.reason !== undefined && <p className="text-muted-foreground">{change.reason}</p>}
		</>
	)
}

function ChangeRow(props: ChangeRowProps) {
	const { change } = props
	const rowClass = "flex flex-col gap-0.5 py-2 text-sm wrap-anywhere"

	if (change.printJobId === undefined) {
		return (
			<li className={rowClass}>
				<ChangeLines change={change} />
			</li>
		)
	}

	return (
		<li>
			<Link to="/prints/$id" params={{ id: change.printJobId }} className={rowClass}>
				<ChangeLines change={change} />
			</Link>
		</li>
	)
}

interface WeighFormProps {
	spool: Spool
	onDone: () => void
}

function WeighForm(props: WeighFormProps) {
	const id = useId()
	const [typed, setTyped] = useState("")
	const weigh = useWeighSpool()
	const read = readGrams(typed)

	const save = () => {
		if (read === undefined) return

		weigh.mutate({ id: props.spool.id, remainingGrams: read }, { onSuccess: props.onDone })
	}

	return (
		<div className="flex flex-col gap-3">
			<Field>
				<FieldLabel htmlFor={`${id}-grams`}>Filament on the scale, without the reel (g)</FieldLabel>
				<Input
					id={`${id}-grams`}
					inputMode="decimal"
					autoComplete="off"
					value={typed}
					readOnly={weigh.isPending}
					onChange={(event) => setTyped(event.target.value)}
				/>
				<FieldDescription>
					{read === undefined
						? `The spool shows ${formatGrams(props.spool.remainingGrams)}.`
						: weighingText(props.spool.remainingGrams, read)}
				</FieldDescription>
			</Field>
			{weigh.isError && <FieldError>{problemText("Not saved", weigh.error)}</FieldError>}
			<div className="flex gap-2">
				<Button disabled={read === undefined || weigh.isPending} onClick={save}>
					Save weighing
				</Button>
				<Button variant="ghost" disabled={weigh.isPending} onClick={props.onDone}>
					Cancel
				</Button>
			</div>
		</div>
	)
}

export function SpoolChanges(props: SpoolChangesProps) {
	const { data: changes } = useSuspenseQuery(getSpoolChangesQueryOptions(props.spool.id))
	const [weighing, setWeighing] = useState(false)

	return (
		<Panel title="Grams">
			{weighing ? (
				<WeighForm spool={props.spool} onDone={() => setWeighing(false)} />
			) : (
				<Button variant="outline" className="w-fit" onClick={() => setWeighing(true)}>
					Weigh
				</Button>
			)}
			{changes.length === 0 ? (
				<p className="text-sm text-muted-foreground">No changes yet.</p>
			) : (
				<ul className="divide-y border-t">
					{changes.map((change) => (
						<ChangeRow key={change.id} change={change} />
					))}
				</ul>
			)}
		</Panel>
	)
}
