interface NewerValueProps {
	value: string | undefined
}

export function NewerValue(props: NewerValueProps) {
	if (props.value === undefined) return null

	return (
		<p className="text-sm font-medium whitespace-pre-wrap text-late wrap-anywhere">
			Changed meanwhile to: {props.value}
		</p>
	)
}
