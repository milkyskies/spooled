import { useSuspenseQuery } from "@tanstack/react-query"
import { DesignTag } from "@/features/designs/components/design-tag"
import { arrangeDesigns } from "@/features/designs/design-groups"
import { useFilamentName } from "@/features/designs/use-filament-name"
import { Panel } from "@/features/shared/components/panel"
import type { Design } from "@/models/design"
import { getAllDesignCostsQueryOptions } from "@/services/api/design/get-all-design-costs-query-options"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"

export function DesignsBoard() {
	const { data: designs } = useSuspenseQuery(getDesignsQueryOptions())
	const { data: costs } = useSuspenseQuery(getAllDesignCostsQueryOptions())
	const filamentName = useFilamentName()

	const arranged = arrangeDesigns(designs)

	const hang = (hung: ReadonlyArray<Design>) => (
		<ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
			{hung.map((design) => (
				<DesignTag
					key={design.slug}
					design={design}
					costs={costs.find((entry) => entry.designSlug === design.slug)}
					filamentName={filamentName}
				/>
			))}
		</ul>
	)

	return (
		<div className="flex flex-col gap-8">
			<Panel title="Designs" aside={arranged.current.length > 0 && arranged.current.length}>
				{arranged.current.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						{arranged.retired.length === 0
							? "No designs recorded yet. Claude adds them through MCP."
							: "Every design is retired."}
					</p>
				) : (
					hang(arranged.current)
				)}
			</Panel>
			{arranged.retired.length > 0 && (
				<Panel title="Retired" aside={arranged.retired.length}>
					{hang(arranged.retired)}
				</Panel>
			)}
		</div>
	)
}
