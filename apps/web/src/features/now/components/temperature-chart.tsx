import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Button } from "@/features/shared/ui/button"
import type { HeaterSample } from "@/models/printer-history"
import { getPrinterHistoryQueryOptions } from "@/services/api/printer/get-printer-history-query-options"
import { type ChartFrame, linePath, valueRange } from "../chart-paths"

const hourChoices = [1, 6, 24, 168] as const

const width = 600
const height = 140

interface Line {
	label: string
	tone: string
	value: (sample: HeaterSample) => number | undefined
	target: (sample: HeaterSample) => number | undefined
}

const lines: ReadonlyArray<Line> = [
	{ label: "Nozzle", tone: "text-late", value: (s) => s.nozzle, target: (s) => s.nozzleTarget },
	{ label: "Bed", tone: "text-live", value: (s) => s.bed, target: (s) => s.bedTarget },
	{
		label: "Chamber",
		tone: "text-muted-foreground",
		value: (s) => s.chamber,
		target: () => undefined,
	},
]

export function TemperatureChart() {
	const [hours, setHours] = useState<(typeof hourChoices)[number]>(24)
	const { data: history, isPending, isError } = useQuery(getPrinterHistoryQueryOptions(hours))

	const samples = history?.samples ?? []
	const to = new Date()
	const frame: ChartFrame = {
		from: new Date(to.getTime() - hours * 3_600_000),
		to,
		...valueRange(samples),
		width,
		height,
	}

	return (
		<div className="flex flex-col gap-2">
			<fieldset className="flex gap-1 border-0 p-0">
				<legend className="sr-only">Hours to show</legend>
				{hourChoices.map((choice) => (
					<Button
						key={choice}
						type="button"
						size="sm"
						variant={choice === hours ? "secondary" : "outline"}
						aria-pressed={choice === hours}
						onClick={() => setHours(choice)}
					>
						{choice === 168 ? "7 d" : `${choice} h`}
					</Button>
				))}
			</fieldset>
			{isError && <p className="text-sm text-late">The history did not load.</p>}
			{!isError && !isPending && samples.length === 0 && (
				<p className="text-sm text-muted-foreground">
					Nothing was heating or printing in these hours.
				</p>
			)}
			{samples.length > 0 && history && (
				<>
					<svg
						viewBox={`0 0 ${width} ${height}`}
						className="h-36 w-full"
						role="img"
						aria-label={`Nozzle, bed and chamber temperatures over the last ${hours} hours, ${frame.lowest} to ${frame.highest} degrees`}
						preserveAspectRatio="none"
					>
						{lines.map((line) => (
							<g key={line.label} className={line.tone} fill="none" stroke="currentColor">
								<path
									d={linePath(samples, line.target, frame, history.bucketMinutes * 3)}
									strokeWidth={1}
									strokeDasharray="4 4"
									opacity={0.6}
									vectorEffect="non-scaling-stroke"
								/>
								<path
									d={linePath(samples, line.value, frame, history.bucketMinutes * 3)}
									strokeWidth={2}
									vectorEffect="non-scaling-stroke"
								/>
							</g>
						))}
					</svg>
					<p className="flex justify-between text-xs text-muted-foreground">
						<span>{frame.lowest}°</span>
						<span>{frame.highest}°</span>
					</p>
					<ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
						{lines.map((line) => (
							<li key={line.label} className={line.tone}>
								{line.label}
							</li>
						))}
						<li className="text-muted-foreground">dashed: the target</li>
					</ul>
				</>
			)}
		</div>
	)
}
