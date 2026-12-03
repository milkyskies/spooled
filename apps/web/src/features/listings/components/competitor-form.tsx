import { type FormEvent, useId, useState } from "react"
import { imageUrlsOf } from "@/features/listings/competitor-groups"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { Textarea } from "@/features/shared/ui/textarea"
import { useSaveCompetitorSnapshot } from "@/services/api/competitor/use-save-competitor-snapshot"

interface CompetitorFormProps {
	listingId: string
	onClose: () => void
}

const webAddress = /^https?:\/\/\S+$/u

// The owner reads the competitor's page in the shop's app and pastes what it shows. spooled never opens the page.
export function CompetitorForm(props: CompetitorFormProps) {
	const id = useId()
	const save = useSaveCompetitorSnapshot()
	const [shopName, setShopName] = useState("")
	const [url, setUrl] = useState("")
	const [title, setTitle] = useState("")
	const [price, setPrice] = useState("")
	const [images, setImages] = useState("")
	const [note, setNote] = useState("")

	const priceYen = Number(price)
	const imageUrls = imageUrlsOf(images)
	const problem = !webAddress.test(url.trim())
		? "The address of the listing must start with http or https."
		: imageUrls.some((image) => !webAddress.test(image))
			? "Every image address must start with http or https."
			: undefined
	const ready =
		shopName.trim() !== "" &&
		title.trim() !== "" &&
		price.trim() !== "" &&
		Number.isInteger(priceYen) &&
		priceYen >= 0 &&
		problem === undefined

	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()

		if (!ready || save.isPending) return

		save.mutate(
			{
				listingId: props.listingId,
				snapshot: {
					shopName: shopName.trim(),
					url: url.trim(),
					title: title.trim(),
					priceYen,
					imageUrls,
					note: note.trim() === "" ? null : note.trim(),
				},
			},
			{ onSuccess: props.onClose },
		)
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-3 p-3">
			<Field>
				<FieldLabel htmlFor={`${id}-shop`}>Shop name</FieldLabel>
				<Input
					id={`${id}-shop`}
					autoComplete="off"
					maxLength={200}
					value={shopName}
					onChange={(event) => setShopName(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-url`}>Address of the listing</FieldLabel>
				<Input
					id={`${id}-url`}
					type="url"
					inputMode="url"
					autoComplete="off"
					value={url}
					onChange={(event) => setUrl(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
				<Input
					id={`${id}-title`}
					lang="ja"
					autoComplete="off"
					maxLength={500}
					value={title}
					onChange={(event) => setTitle(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-price`}>Price in yen</FieldLabel>
				<Input
					id={`${id}-price`}
					inputMode="numeric"
					autoComplete="off"
					value={price}
					onChange={(event) => setPrice(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-images`}>Image addresses, one per line</FieldLabel>
				<Textarea
					id={`${id}-images`}
					autoComplete="off"
					value={images}
					onChange={(event) => setImages(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-note`}>Note</FieldLabel>
				<Input
					id={`${id}-note`}
					autoComplete="off"
					value={note}
					onChange={(event) => setNote(event.target.value)}
				/>
			</Field>
			{url.trim() !== "" && problem !== undefined && (
				<p role="alert" className="text-sm font-medium text-late">
					{problem}
				</p>
			)}
			{save.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The snapshot was not saved", save.error)}
				</p>
			)}
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={save.isPending} onClick={props.onClose}>
					Close
				</Button>
				<Button type="submit" disabled={!ready || save.isPending}>
					Save
				</Button>
			</div>
		</form>
	)
}
