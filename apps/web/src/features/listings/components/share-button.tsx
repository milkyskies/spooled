import { Download, Share } from "lucide-react"
import { useState } from "react"
import { canShare, downloadFile, imageFileName } from "@/features/listings/image-file"
import { useListingFile } from "@/features/listings/use-listing-file"
import { Button } from "@/features/shared/ui/button"
import type { Listing, ListingImage } from "@/models/listing"

interface ShareButtonProps {
	listing: Listing
	image: ListingImage & { readonly file: NonNullable<ListingImage["file"]> }
	className?: string
}

export function ShareButton(props: ShareButtonProps) {
	const { blob } = useListingFile({
		listingId: props.listing.id,
		imageId: props.image.id,
		fileId: props.image.file.id,
	})
	const [failed, setFailed] = useState(false)

	const file =
		blob &&
		new File([blob], imageFileName(props.listing, props.image), {
			type: props.image.file.contentType,
		})
	const shares = file !== undefined && canShare(file)

	const handOver = async () => {
		if (!file) return

		setFailed(false)

		if (!shares) return downloadFile(file)

		try {
			await navigator.share({ files: [file] })
		} catch (error) {
			// Closing the share sheet without choosing is not a failure.
			setFailed(!(error instanceof DOMException && error.name === "AbortError"))
		}
	}

	return (
		<Button className={props.className} disabled={!file} onClick={() => void handOver()}>
			{shares ? <Share aria-hidden /> : <Download aria-hidden />}
			{failed ? "Not shared" : shares ? "Share" : "Download"}
			<span className="sr-only"> {props.image.job}</span>
		</Button>
	)
}
