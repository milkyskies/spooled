import { Plus } from "lucide-react"
import { useState } from "react"
import { PartForm } from "@/features/shared/components/part-form"
import { TextField } from "@/features/shared/components/text-field"
import { Button } from "@/features/shared/ui/button"
import { failureText } from "@/models/failure"
import { failureOfError, isConflict } from "@/services/api/api-failure"
import { useCreateProduct } from "@/services/api/product/use-create-product"

interface AddProductProps {
	designSlug: string
}

interface AddFormProps extends AddProductProps {
	onClose: () => void
}

const skuPattern = /^[A-Z0-9]+(-[A-Z0-9]+)*$/u

const problemOf = (error: Error | null): string | undefined => {
	if (!error) return undefined

	return isConflict(error)
		? "Another product has this SKU."
		: `The product was not added. ${failureText(failureOfError(error))}`
}

function AddForm(props: AddFormProps) {
	const create = useCreateProduct()
	const [name, setName] = useState("")
	const [variant, setVariant] = useState("")
	const [sku, setSku] = useState("")

	const trimmedName = name.trim()
	const trimmedVariant = variant.trim()
	const complete = Boolean(trimmedName) && skuPattern.test(sku)

	const submit = () => {
		create.mutate(
			{
				designSlug: props.designSlug,
				sku,
				name: trimmedName,
				variant: trimmedVariant === "" ? undefined : trimmedVariant,
			},
			{ onSuccess: props.onClose },
		)
	}

	return (
		<PartForm
			label="Add a product"
			submitLabel="Add product"
			busy={create.isPending}
			complete={complete}
			problem={problemOf(create.error)}
			onSubmit={submit}
			onCancel={props.onClose}
		>
			<TextField
				label="Name"
				autoFocus
				value={name}
				disabled={create.isPending}
				onChange={setName}
			/>
			<TextField
				label="Variant"
				value={variant}
				hint="Optional, such as a colour or a size."
				disabled={create.isPending}
				onChange={setVariant}
			/>
			<TextField
				label="SKU"
				value={sku}
				hint="Uppercase words joined by hyphens."
				disabled={create.isPending}
				onChange={(value) => setSku(value.toUpperCase())}
			/>
		</PartForm>
	)
}

export function AddProduct(props: AddProductProps) {
	const [open, setOpen] = useState(false)

	if (open) return <AddForm designSlug={props.designSlug} onClose={() => setOpen(false)} />

	return (
		<Button variant="outline" className="w-fit" onClick={() => setOpen(true)}>
			<Plus aria-hidden />
			Add product
		</Button>
	)
}
