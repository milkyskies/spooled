import { CostLine } from "@/features/designs/components/cost-line"
import { purposeLabels, spentWording, yenOrUnknown } from "@/features/designs/cost-wording"
import { Panel } from "@/features/shared/components/panel"
import type { DesignCosts } from "@/models/design-costs"

interface PrintSpendProps {
	costs: DesignCosts
}

const countPrints = (count: number) => `${count} ${count === 1 ? "print" : "prints"}`

export function PrintSpend(props: PrintSpendProps) {
	const costs = props.costs
	const total = spentWording(costs)

	return (
		<Panel title="Spent on printing" aside={costs.printCount > 0 && countPrints(costs.printCount)}>
			{costs.printCount === 0 ? (
				<p className="text-sm text-muted-foreground">Not printed yet.</p>
			) : (
				<dl className="max-w-xl bg-ticket px-3 py-1 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
					{costs.spentByPurpose
						.filter((spend) => spend.printCount > 0)
						.map((spend) => (
							<CostLine
								key={spend.purpose}
								label={purposeLabels[spend.purpose]}
								value={`${countPrints(spend.printCount)}, ${yenOrUnknown(spend.spentYen)}`}
							/>
						))}
					<CostLine label="Total" value={total.value} note={total.note} strong />
				</dl>
			)}
		</Panel>
	)
}
