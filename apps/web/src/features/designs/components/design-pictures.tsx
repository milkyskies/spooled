import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { designPictures } from "@/features/designs/design-pictures"
import { PictureThumb } from "@/features/shared/components/picture-thumb"
import { PictureViewer } from "@/features/shared/components/picture-viewer"
import { problemText } from "@/features/shared/problem-text"
import { getDesignRendersQueryOptions } from "@/services/api/design/get-design-renders-query-options"
import { getListingsQueryOptions } from "@/services/api/listing/get-listings-query-options"

interface DesignPicturesProps {
	slug: string
}

// The renders and every made image of the design's listings in one grid, three to a row on a phone.
export function DesignPictures(props: DesignPicturesProps) {
	const renders = useQuery(getDesignRendersQueryOptions(props.slug))
	const listings = useQuery(getListingsQueryOptions())
	const [viewing, setViewing] = useState<number>()
	const pictures = designPictures(props.slug, renders.data ?? [], listings.data ?? [])
	const loading = renders.isPending || listings.isPending
	const error = renders.error ?? listings.error

	return (
		<section aria-label="Pictures" className="flex flex-col gap-2 border-t p-3">
			<h2 className="text-sm font-medium">Pictures</h2>
			{pictures.length > 0 && (
				<ul className="grid grid-cols-3 gap-1.5">
					{pictures.map((picture, position) => (
						<li key={picture.key} className="min-w-0">
							<PictureThumb picture={picture} onOpen={() => setViewing(position)} />
						</li>
					))}
				</ul>
			)}
			{pictures.length === 0 && !loading && !error && (
				<p className="text-sm text-muted-foreground">
					No pictures yet. Renders and the images of this design's listings show here.
				</p>
			)}
			{error && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The pictures did not load", error)}
				</p>
			)}
			{viewing !== undefined && (
				<PictureViewer
					pictures={pictures}
					index={viewing}
					onIndex={setViewing}
					onClose={() => setViewing(undefined)}
				/>
			)}
		</section>
	)
}
