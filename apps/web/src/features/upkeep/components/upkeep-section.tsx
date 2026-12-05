import { useSuspenseQueries } from "@tanstack/react-query"
import { useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { TextField } from "@/features/shared/components/text-field"
import { Button } from "@/features/shared/ui/button"
import { AddUpkeepTask } from "@/features/upkeep/components/add-upkeep-task"
import { UpkeepTaskRow } from "@/features/upkeep/components/upkeep-task-row"
import { hoursOf } from "@/features/upkeep/upkeep-wording"
import { formatDayOfYear, japanDay } from "@/lib/format"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"
import { getUpkeepQueryOptions } from "@/services/api/upkeep/get-upkeep-query-options"
import {
	useDeleteUpkeepLogEntry,
	useSetPrinterBaseline,
} from "@/services/api/upkeep/use-upkeep-changes"

function BaselineForm(props: { currentMinutes: number }) {
	const [hours, setHours] = useState(String(Math.floor(props.currentMinutes / 60)))
	const save = useSetPrinterBaseline()
	const value = Number(hours)
	const valid = hours.trim() !== "" && Number.isInteger(value) && value >= 0

	return (
		<form
			className="flex items-end gap-2"
			onSubmit={(event) => {
				event.preventDefault()
				save.mutate(value)
			}}
		>
			<div className="w-56 min-w-0 shrink">
				<TextField
					label="Hours printed before spooled counted"
					value={hours}
					disabled={save.isPending}
					onChange={setHours}
				/>
			</div>
			<Button type="submit" variant="outline" disabled={!valid || save.isPending}>
				Save
			</Button>
		</form>
	)
}

function LogRow(props: { id: string; text: string; detail: string | undefined }) {
	const remove = useDeleteUpkeepLogEntry()

	return (
		<li className="flex items-start justify-between gap-3 py-2">
			<div className="min-w-0">
				<p className="text-sm font-medium wrap-anywhere">{props.text}</p>
				{props.detail && (
					<p className="text-sm text-muted-foreground wrap-anywhere">{props.detail}</p>
				)}
			</div>
			<Button variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(props.id)}>
				Delete
			</Button>
		</li>
	)
}

export function UpkeepSection() {
	const [upkeep, nozzles, beds] = useSuspenseQueries({
		queries: [getUpkeepQueryOptions(), getNozzlesQueryOptions(), getBedsQueryOptions()],
	})
	const data = upkeep.data

	return (
		<Panel title="Upkeep" aside={`Printer ${hoursOf(data.printerMinutes)} printed`}>
			<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<div className="flex min-w-0 flex-col gap-3">
					{data.tasks.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							No upkeep tasks yet. spooled ships none, because no interval is known for the X2D.
						</p>
					) : (
						<ul className="divide-y tile px-3">
							{data.tasks.map((task) => (
								<UpkeepTaskRow key={task.id} task={task} />
							))}
						</ul>
					)}
					<AddUpkeepTask
						nozzles={nozzles.data.filter((nozzle) => !nozzle.retired)}
						beds={beds.data.filter((bed) => !bed.retired)}
					/>
				</div>
				<div className="flex min-w-0 flex-col gap-6">
					<BaselineForm currentMinutes={data.printerBaselineMinutes} />
					{data.log.length > 0 && (
						<Panel title="Upkeep log" as="h3">
							<ul className="divide-y tile px-3">
								{data.log.map((entry) => (
									<LogRow
										key={entry.id}
										id={entry.id}
										text={`${entry.taskName}, ${entry.ownerName}`}
										detail={[formatDayOfYear(japanDay(entry.doneAt)), entry.doneBy, entry.comment]
											.filter((part) => part !== undefined)
											.join(" · ")}
									/>
								))}
							</ul>
						</Panel>
					)}
				</div>
			</div>
		</Panel>
	)
}
