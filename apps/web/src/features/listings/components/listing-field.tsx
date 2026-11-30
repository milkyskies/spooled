import { type ReactNode, useState } from "react"
import { CopyButton } from "@/features/listings/components/copy-button"
import { FieldFindings } from "@/features/listings/components/field-findings"
import { TextEditor } from "@/features/listings/components/text-editor"
import { fieldLabels } from "@/features/listings/listing-wording"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import type { Listing, ListingFinding, ListingSize, ListingTextField } from "@/models/listing"
import type { ListingsUpdateListingBody } from "@/services/api/_generated/spooled"
import { useUpdateListing } from "@/services/api/listing/use-update-listing"

interface ListingFieldProps {
	listing: Listing
	field: ListingTextField
	findingField?: ListingFinding["field"]
	// What is stored, which the editor opens with.
	stored: string
	// What the copy button puts on the clipboard. Undefined means nothing is written.
	copied: string | undefined
	copyLabel?: string
	oneLine?: boolean
	hint?: string
	sizes?: ReadonlyArray<ListingSize>
	describe: (text: string) => { readonly text: string; readonly isPast: boolean }
	changeOf: (text: string) => ListingsUpdateListingBody
	children: ReactNode
}

export function ListingField(props: ListingFieldProps) {
	const [editing, setEditing] = useState(false)
	const update = useUpdateListing()
	const label = fieldLabels[props.field]
	const count = props.describe(props.stored)
	const isEmpty = props.copied === undefined
	const isOutOfDate = props.listing.outOfDateFields.includes(props.field)

	const open = () => {
		update.reset()
		setEditing(true)
	}

	const save = (text: string) =>
		update.mutate(
			{ listingId: props.listing.id, change: props.changeOf(text) },
			{ onSuccess: () => setEditing(false) },
		)

	return (
		<section
			aria-label={label}
			className="flex flex-col gap-2 border-t border-dashed border-ticket-foreground/25 px-3 py-3"
		>
			<header
				className={cn(
					"flex flex-wrap justify-between gap-x-3",
					isEmpty && !editing ? "items-center" : "items-baseline",
				)}
			>
				<h2 className="font-heading text-lg font-semibold leading-tight">{label}</h2>
				{!editing && isEmpty && (
					<Button variant="outline" className="min-w-32" onClick={open}>
						Write
						<span className="sr-only"> {label}</span>
					</Button>
				)}
				{!editing && !isEmpty && (
					<p
						className={cn(
							"text-sm",
							count.isPast ? "font-medium text-late" : "text-ticket-foreground/70",
						)}
					>
						{count.text}
					</p>
				)}
			</header>
			{editing ? (
				<TextEditor
					label={label}
					start={props.stored}
					oneLine={props.oneLine}
					hint={props.hint}
					sizes={props.sizes}
					describe={props.describe}
					busy={update.isPending}
					failed={update.isError}
					onSave={save}
					onCancel={() => setEditing(false)}
				/>
			) : (
				<>
					{!isEmpty && props.children}
					{props.findingField && (
						<FieldFindings listing={props.listing} field={props.findingField} />
					)}
					{isOutOfDate && (
						<p className="text-sm font-medium text-late">
							{props.listing.shopName} still shows the older text.
						</p>
					)}
					{props.copied !== undefined && (
						<div className="flex gap-2">
							<CopyButton
								className="flex-1"
								label={props.copyLabel ?? "Copy"}
								name={label}
								text={props.copied}
							/>
							<Button variant="outline" className="min-w-24" onClick={open}>
								Edit
								<span className="sr-only"> {label}</span>
							</Button>
						</div>
					)}
				</>
			)}
		</section>
	)
}
