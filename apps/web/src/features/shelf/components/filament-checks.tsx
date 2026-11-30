import { useSuspenseQueries } from "@tanstack/react-query"
import { Panel } from "@/features/shared/components/panel"
import { FilamentRow } from "@/features/shelf/components/filament-row"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getFittedQueryOptions } from "@/services/api/fitted/get-fitted-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"

export function FilamentChecks() {
	const [filaments, fitted, nozzles, beds] = useSuspenseQueries({
		queries: [
			getFilamentsQueryOptions(),
			getFittedQueryOptions(),
			getNozzlesQueryOptions(),
			getBedsQueryOptions(),
		],
	})

	const count = filaments.data.length

	return (
		<Panel title="Filaments" aside={`${count} ${count === 1 ? "filament" : "filaments"}`}>
			{count === 0 ? (
				<p className="text-sm text-muted-foreground">
					No filaments are recorded yet. Claude adds them through MCP, and then their limits and
					test prints show here.
				</p>
			) : (
				<ul className="divide-y rounded-md border bg-card">
					{filaments.data
						.toSorted((left, right) => left.name.localeCompare(right.name))
						.map((filament) => (
							<FilamentRow
								key={filament.key}
								filament={filament}
								fitted={fitted.data}
								nozzles={nozzles.data}
								beds={beds.data}
							/>
						))}
				</ul>
			)}
		</Panel>
	)
}
