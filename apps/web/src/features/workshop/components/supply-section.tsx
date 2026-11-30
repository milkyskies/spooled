import { useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { SupplyRow } from "@/features/workshop/components/supply-row"
import type { WorkshopItem } from "@/models/workshop-item"

interface SupplySectionProps {
	items: ReadonlyArray<WorkshopItem>
}

export function SupplySection(props: SupplySectionProps) {
	const [failed, setFailed] = useState<WorkshopItem>()

	// The row shows its own failure, except when the supply was deleted elsewhere and the refetch takes the row away.
	const removed = failed && !props.items.some((item) => item.id === failed.id) ? failed : undefined
	return (
		<Panel
			title="Supplies"
			aside={props.items.length > 0 && props.items.length}
			className="min-w-0"
		>
			{removed && (
				<p role="alert" className="pb-2 text-sm font-medium text-late wrap-anywhere">
					The level did not change. {removed.name} is no longer on the supplies list.
				</p>
			)}
			{props.items.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					No supplies listed yet. Claude adds them through MCP.
				</p>
			) : (
				<ul className="gap-x-8 bg-ticket px-3 py-1 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)] xl:columns-2">
					{props.items.map((item) => (
						<SupplyRow key={item.id} item={item} onFailed={setFailed} />
					))}
				</ul>
			)}
		</Panel>
	)
}
