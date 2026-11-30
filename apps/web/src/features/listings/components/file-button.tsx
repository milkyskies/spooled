import { type ChangeEvent, useRef } from "react"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"

interface FileButtonProps {
	label: string
	name: string
	disabled: boolean
	className?: string
	onFile: (file: File) => void
}

export function FileButton(props: FileButtonProps) {
	const input = useRef<HTMLInputElement>(null)

	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0]

		if (file) props.onFile(file)

		// The browser fires no change for the same file twice, so a retry needs an empty input.
		event.target.value = ""
	}

	return (
		<>
			<Input
				ref={input}
				type="file"
				accept="image/jpeg,image/png,image/webp"
				className="hidden"
				aria-label={props.name}
				onChange={handleChange}
			/>
			<Button
				variant="outline"
				className={props.className}
				disabled={props.disabled}
				onClick={() => input.current?.click()}
			>
				{props.label}
			</Button>
		</>
	)
}
