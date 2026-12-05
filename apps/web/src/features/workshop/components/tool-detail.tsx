import { ChevronLeft } from "lucide-react"
import { type ReactNode, useState } from "react"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { Button } from "@/features/shared/ui/button"
import { PartEditor } from "@/features/workshop/components/part-editor"
import { SupplyLevelChoice } from "@/features/workshop/components/supply-level-choice"
import { kindLabels, type ToolRow } from "@/features/workshop/tool-rows"
import type { WorkshopItem } from "@/models/workshop-item"

interface FactProps {
	term: string
	children: ReactNode
}

function Fact(props: FactProps) {
	return (
		<div className="flex items-baseline justify-between gap-3 border-b py-1.5 text-sm">
			<dt className="shrink-0 text-muted-foreground">{props.term}</dt>
			<dd className="min-w-0 text-right wrap-anywhere">{props.children}</dd>
		</div>
	)
}

interface ToolFactsProps {
	row: ToolRow
	onFailed: (item: WorkshopItem) => void
}

function ToolFacts(props: ToolFactsProps) {
	const { row } = props
	const [editing, setEditing] = useState(false)

	return (
		<div className="flex flex-col gap-4">
			<dl className="border-t">
				<Fact term="Kind">{kindLabels[row.kind]}</Fact>
				<Fact term="Where">
					{row.place ?? (row.source === "part" ? "Off the printer" : "Not given")}
				</Fact>
				{row.facts && <Fact term={row.kind === "bed" ? "Type" : "Size"}>{row.facts}</Fact>}
			</dl>
			{row.notes.length > 0 && (
				<ul className="flex flex-col gap-1">
					{row.notes.map((note) => (
						<li key={note} className="text-sm whitespace-pre-wrap wrap-anywhere">
							{note}
						</li>
					))}
				</ul>
			)}
			{row.source === "item" && row.item.kind === "supply" && (
				<div className="flex flex-col gap-1.5">
					<p className="text-sm font-medium">How much is left</p>
					<SupplyLevelChoice item={row.item} onFailed={props.onFailed} />
				</div>
			)}
			{row.source === "item" && (
				<p className="text-xs text-muted-foreground">Claude changes workshop items through MCP.</p>
			)}
			{row.source === "part" &&
				(editing ? (
					<PartEditor
						part={row.part}
						partKey={row.partKey}
						name={row.name}
						retired={row.retired}
						onClose={() => setEditing(false)}
					/>
				) : (
					<Button variant="outline" className="self-start" onClick={() => setEditing(true)}>
						{row.retired ? "Rename" : "Rename or retire"}
					</Button>
				))}
		</div>
	)
}

interface ToolDetailProps {
	row: ToolRow
	onClose: () => void
	onFailed: (item: WorkshopItem) => void
}

export function ToolPanel(props: ToolDetailProps) {
	return (
		<DetailPanel
			label={kindLabels[props.row.kind]}
			title={
				<>
					<h2 className="type-heading wrap-anywhere">{props.row.name}</h2>
					<p className="text-xs text-muted-foreground">{kindLabels[props.row.kind]}</p>
				</>
			}
			onClose={props.onClose}
		>
			<div className="p-3">
				<ToolFacts row={props.row} onFailed={props.onFailed} />
			</div>
		</DetailPanel>
	)
}

export function ToolView(props: ToolDetailProps) {
	return (
		<article aria-label={kindLabels[props.row.kind]} className="flex flex-col gap-4">
			<Button variant="ghost" className="-ml-3 w-fit" onClick={props.onClose}>
				<ChevronLeft aria-hidden className="size-5" />
				Tools
			</Button>
			<div className="min-w-0">
				<h1 className="type-large wrap-anywhere">{props.row.name}</h1>
				<p className="text-sm text-muted-foreground">{kindLabels[props.row.kind]}</p>
			</div>
			<ToolFacts row={props.row} onFailed={props.onFailed} />
		</article>
	)
}
