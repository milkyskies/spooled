import { Check } from "lucide-react"
import { lifecycle, statusLabels } from "@/features/designs/design-groups"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import type { Design } from "@/models/design"
import { useUpdateDesign } from "@/services/api/design/use-update-design"

interface StatusPickerProps {
	design: Design
}

export function StatusPicker(props: StatusPickerProps) {
	const update = useUpdateDesign({ optimistic: true })

	const choose = (status: Design["status"]) => {
		// A second tap waits for the first answer, because two requests for one design could arrive in either order.
		if (update.isPending || status === props.design.status) return

		update.mutate({ slug: props.design.slug, change: { status } })
	}

	return (
		<div>
			<fieldset className="grid grid-cols-3">
				<legend className="pb-1 text-sm font-medium">Status</legend>
				{lifecycle.map((status) => {
					const pressed = props.design.status === status

					return (
						<Button
							key={status}
							variant="ghost"
							aria-pressed={pressed}
							className={cn(
								"gap-1 rounded-none px-1 font-heading text-lg font-semibold uppercase text-ticket-foreground/70 focus-visible:z-10",
								pressed &&
									"bg-foreground font-bold text-background hover:bg-foreground hover:text-background",
							)}
							onClick={() => choose(status)}
						>
							{pressed && <Check aria-hidden strokeWidth={3} />}
							{statusLabels[status]}
						</Button>
					)
				})}
			</fieldset>
			{update.isError && (
				<p role="alert" className="pt-1 text-sm font-medium text-late">
					The status did not change. Try again.
				</p>
			)}
		</div>
	)
}
