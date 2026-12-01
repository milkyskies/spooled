import { useSuspenseQueries } from "@tanstack/react-query"
import { FittedRow } from "@/features/now/components/fitted-row"
import { bedView, nozzleView } from "@/features/now/fitted-wording"
import { Panel } from "@/features/shared/components/panel"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getFittedQueryOptions } from "@/services/api/fitted/get-fitted-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"

export function FittedPanel() {
	const [fitted, nozzles, beds] = useSuspenseQueries({
		queries: [getFittedQueryOptions(), getNozzlesQueryOptions(), getBedsQueryOptions()],
	})
	const views = [
		nozzleView(fitted.data.leftNozzle, nozzles.data),
		nozzleView(fitted.data.rightNozzle, nozzles.data),
		bedView(fitted.data.bed, beds.data),
	]

	return (
		<Panel title="On the printer">
			<ul className="tile divide-y px-4">
				{views.map((view) => (
					<FittedRow key={view.position} view={view} />
				))}
			</ul>
		</Panel>
	)
}
