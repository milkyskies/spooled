import { ArrowDown, ArrowUp } from "lucide-react"
import { useState } from "react"
import { FileButton } from "@/features/listings/components/file-button"
import { ImageForm, type ImageValues } from "@/features/listings/components/image-form"
import { ImagePlace } from "@/features/listings/components/image-place"
import { ShareButton } from "@/features/listings/components/share-button"
import { kindLabels } from "@/features/listings/listing-wording"
import { useImageUpload } from "@/features/listings/use-image-upload"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import type { Listing, ListingImage } from "@/models/listing"
import { useRemoveListingImage } from "@/services/api/listing/use-remove-listing-image"
import { useUpdateListingImage } from "@/services/api/listing/use-update-listing-image"

interface ImageRowProps {
	listing: Listing
	image: ListingImage
	position: number
	moving: boolean
	onMove: (to: number) => void
	onOpen: () => void
}

interface RemoveImageProps {
	listing: Listing
	image: ListingImage
}

function RemoveImage(props: RemoveImageProps) {
	const [confirming, setConfirming] = useState(false)
	const remove = useRemoveListingImage()

	if (!confirming) {
		return (
			<Button variant="destructive" onClick={() => setConfirming(true)}>
				Remove this image
			</Button>
		)
	}

	return (
		<div className="flex flex-col gap-2 border-l-4 border-late pl-3">
			<p className="text-sm">Remove it from {props.listing.shopName}? Other shops keep theirs.</p>
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={remove.isPending} onClick={() => setConfirming(false)}>
					Keep
				</Button>
				<Button
					variant="destructive"
					disabled={remove.isPending}
					onClick={() => remove.mutate({ listingId: props.listing.id, imageId: props.image.id })}
				>
					Remove
				</Button>
			</div>
			{remove.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The image was not removed", remove.error)}
				</p>
			)}
		</div>
	)
}

export function ImageRow(props: ImageRowProps) {
	const { listing, image, position } = props
	const [editing, setEditing] = useState(false)
	const update = useUpdateListingImage()
	const upload = useImageUpload(listing.id)
	const { file } = image

	const save = (values: ImageValues) =>
		update.mutate(
			{ listingId: listing.id, imageId: image.id, change: values },
			{ onSuccess: () => setEditing(false) },
		)

	return (
		<li className="flex flex-col gap-3 border-t p-3">
			<div className="flex gap-3">
				<ImagePlace
					listingId={listing.id}
					image={image}
					className="w-28 self-start sm:w-36"
					onOpen={props.onOpen}
				/>
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<h3
						lang="ja"
						className="type-heading [line-break:strict] [word-break:auto-phrase] wrap-anywhere"
					>
						{position + 1}. {image.job}
					</h3>
					<p className="text-sm text-muted-foreground">{kindLabels[image.kind]}</p>
					{image.note && <p className="text-sm wrap-anywhere">{image.note}</p>}
					<div className="mt-auto flex gap-2">
						<Button
							variant="outline"
							className="w-11 px-0"
							aria-label={`Move ${image.job} up`}
							disabled={props.moving || position === 0}
							onClick={() => props.onMove(position - 1)}
						>
							<ArrowUp aria-hidden />
						</Button>
						<Button
							variant="outline"
							className="w-11 px-0"
							aria-label={`Move ${image.job} down`}
							disabled={props.moving || position === listing.images.length - 1}
							onClick={() => props.onMove(position + 1)}
						>
							<ArrowDown aria-hidden />
						</Button>
						<Button
							variant="outline"
							className="flex-1 px-2"
							aria-expanded={editing}
							onClick={() => setEditing(!editing)}
						>
							Edit
							<span className="sr-only"> {image.job}</span>
						</Button>
					</div>
				</div>
			</div>
			{editing ? (
				<ImageForm
					start={{ job: image.job, kind: image.kind, note: image.note ?? null }}
					submitLabel={update.isPending ? "Saving" : "Save"}
					busy={update.isPending}
					problem={
						update.isError ? problemText("The image was not saved", update.error) : undefined
					}
					onSubmit={save}
					onCancel={() => setEditing(false)}
				>
					<RemoveImage listing={listing} image={image} />
				</ImageForm>
			) : (
				<div className="flex gap-2">
					{file && <ShareButton listing={listing} image={{ ...image, file }} className="flex-1" />}
					<FileButton
						label={upload.busy ? "Saving the picture" : file ? "Replace" : "Add the picture"}
						name={`Picture for ${image.job}`}
						className="flex-1"
						disabled={upload.busy}
						onFile={(picked) => void upload.upload(image.id, picked)}
					/>
				</div>
			)}
			{upload.problem && (
				<p role="alert" className="text-sm font-medium text-late">
					{upload.problem}
				</p>
			)}
		</li>
	)
}
