import { lifecycle, statusLabels } from "@/features/designs/design-groups"
import { ChoiceButton } from "@/features/shared/components/choice-button"
import { problemText } from "@/features/shared/problem-text"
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
						<ChoiceButton key={status} pressed={pressed} onClick={() => choose(status)}>
							{statusLabels[status]}
						</ChoiceButton>
					)
				})}
			</fieldset>
			{update.isError && (
				<p role="alert" className="pt-1 text-sm font-medium text-late">
					{problemText("The status did not change", update.error)}
				</p>
			)}
		</div>
	)
}
