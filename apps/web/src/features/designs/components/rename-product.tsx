import { Pencil } from "lucide-react"
import { useState } from "react"
import { PartForm } from "@/features/shared/components/part-form"
import { TextField } from "@/features/shared/components/text-field"
import { Button } from "@/features/shared/ui/button"
import type { ProductCosts } from "@/models/design-costs"
import { failureText } from "@/models/failure"
import { failureOfError, isConflict } from "@/services/api/api-failure"
import { useRenameProduct } from "@/services/api/product/use-rename-product"

interface RenameProductProps {
	product: ProductCosts
}

interface RenameFormProps extends RenameProductProps {
	onClose: () => void
}

const skuPattern = /^[A-Z0-9]+(-[A-Z0-9]+)*$/u

const problemOf = (error: Error | null): string | undefined => {
	if (!error) return undefined

	return isConflict(error)
		? "Another product has this SKU."
		: `The product was not renamed. ${failureText(failureOfError(error))}`
}

function RenameForm(props: RenameFormProps) {
	const rename = useRenameProduct()
	const [name, setName] = useState(props.product.name)
	const [sku, setSku] = useState(props.product.sku)

	const trimmedName = name.trim()
	const changed = trimmedName !== props.product.name || sku !== props.product.sku
	const complete = Boolean(trimmedName) && skuPattern.test(sku) && changed

	const submit = () => {
		rename.mutate(
			{
				sku: props.product.sku,
				...(trimmedName !== props.product.name && { name: trimmedName }),
				...(sku !== props.product.sku && { newSku: sku }),
			},
			{ onSuccess: props.onClose },
		)
	}

	return (
		<PartForm
			label="Rename the product"
			submitLabel="Rename"
			busy={rename.isPending}
			complete={complete}
			problem={problemOf(rename.error)}
			onSubmit={submit}
			onCancel={props.onClose}
		>
			<TextField
				label="Name"
				autoFocus
				value={name}
				disabled={rename.isPending}
				onChange={setName}
			/>
			<TextField
				label="SKU"
				value={sku}
				hint="Uppercase words joined by hyphens. The old SKU keeps finding the product, but a listing on a shop keeps it until you change it there."
				disabled={rename.isPending}
				onChange={setSku}
			/>
		</PartForm>
	)
}

export function RenameProduct(props: RenameProductProps) {
	const [open, setOpen] = useState(false)

	if (open) {
		return (
			<div className="py-2">
				<RenameForm product={props.product} onClose={() => setOpen(false)} />
			</div>
		)
	}

	return (
		<Button variant="outline" className="mt-2 w-fit" onClick={() => setOpen(true)}>
			<Pencil aria-hidden />
			Rename
		</Button>
	)
}
