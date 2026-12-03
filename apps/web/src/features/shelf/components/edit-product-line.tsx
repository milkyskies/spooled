import { Pencil } from "lucide-react"
import { useState } from "react"
import { PartForm } from "@/features/shared/components/part-form"
import { TextField } from "@/features/shared/components/text-field"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import type { Filament } from "@/models/filament"
import { useUpdateFilament } from "@/services/api/filament/use-update-filament"

interface EditProductLineProps {
	filament: Filament
}

interface ProductLineFormProps extends EditProductLineProps {
	onClose: () => void
}

const productLinePattern = /^[a-z0-9]+(-[a-z0-9]+)*$/u

function ProductLineForm(props: ProductLineFormProps) {
	const update = useUpdateFilament()
	const [productLine, setProductLine] = useState(props.filament.productLine)

	const complete =
		productLinePattern.test(productLine) && productLine !== props.filament.productLine

	const submit = () => {
		update.mutate({ key: props.filament.key, productLine }, { onSuccess: props.onClose })
	}

	return (
		<PartForm
			label={`Product line of ${props.filament.name}`}
			submitLabel="Save"
			busy={update.isPending}
			complete={complete}
			problem={
				update.error ? problemText("The product line was not saved", update.error) : undefined
			}
			onSubmit={submit}
			onCancel={props.onClose}
		>
			<TextField
				label="Product line"
				autoFocus
				value={productLine}
				hint="Lowercase words joined by hyphens, such as elegoo-rapid-petg. Every colour of one product shares one line, and the joint check counts the colours of one line as the same plastic."
				disabled={update.isPending}
				onChange={setProductLine}
			/>
		</PartForm>
	)
}

export function EditProductLine(props: EditProductLineProps) {
	const [open, setOpen] = useState(false)

	if (open) {
		return <ProductLineForm filament={props.filament} onClose={() => setOpen(false)} />
	}

	return (
		<p className="flex items-center gap-1 text-xs text-muted-foreground">
			Line {props.filament.productLine}
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label={`Change the product line of ${props.filament.name}`}
				onClick={() => setOpen(true)}
			>
				<Pencil aria-hidden />
			</Button>
		</p>
	)
}
