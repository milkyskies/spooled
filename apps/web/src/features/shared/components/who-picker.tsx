import { Check } from "lucide-react"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"

interface WhoPickerProps<Value extends string> {
	legend: string
	options: ReadonlyArray<{ readonly value: Value; readonly label: string }>
	value: Value
	onChange: (value: Value) => void
}

export function WhoPicker<Value extends string>(props: WhoPickerProps<Value>) {
	return (
		<fieldset className="flex">
			<legend className="sr-only">{props.legend}</legend>
			{props.options.map((option) => {
				const pressed = option.value === props.value

				return (
					<Button
						key={option.value}
						variant="ghost"
						aria-pressed={pressed}
						className={cn(
							"min-w-16 flex-1 gap-1 rounded-none px-3 font-heading text-lg font-semibold uppercase text-muted-foreground focus-visible:z-10",
							pressed &&
								"bg-foreground font-bold text-background hover:bg-foreground hover:text-background",
						)}
						onClick={() => props.onChange(option.value)}
					>
						{pressed && <Check aria-hidden strokeWidth={3} />}
						{option.label}
					</Button>
				)
			})}
		</fieldset>
	)
}
