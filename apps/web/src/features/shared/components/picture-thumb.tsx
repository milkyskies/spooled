import { usePictureUrl } from "@/features/shared/use-picture-url"
import type { ViewerPicture } from "@/features/shared/viewer-picture"
import { cn } from "@/lib/utils"

interface PictureThumbProps {
	picture: ViewerPicture
	onOpen: () => void
	className?: string
}

// A square tile that opens the viewer. The tag sits on the picture so the owner sees which shop it belongs to.
export function PictureThumb(props: PictureThumbProps) {
	const { picture } = props
	const file = usePictureUrl(picture.file)

	return (
		<button
			type="button"
			onClick={props.onOpen}
			className={cn(
				"relative block aspect-square w-full min-w-0 overflow-hidden rounded-md bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring",
				props.className,
			)}
		>
			{file.url && (
				<img src={file.url} alt="" className="absolute inset-0 size-full object-cover" />
			)}
			{file.failed && (
				<span className="absolute inset-0 flex items-center justify-center p-1 text-center text-xs text-muted-foreground">
					Did not load
				</span>
			)}
			<span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1.5 py-0.5 text-left text-xs text-white">
				{picture.tag}
			</span>
			<span className="sr-only">
				Open {picture.label}, {picture.tag}
			</span>
		</button>
	)
}
