import { useDesignPicture } from "@/features/designs/use-design-picture"
import { cn } from "@/lib/utils"
import type { Design } from "@/models/design"

interface PictureBoardProps {
	design: Design
	fit: "cover" | "contain"
	className?: string
}

export function PictureBoard(props: PictureBoardProps) {
	const picture = useDesignPicture(props.design)

	return (
		<div
			className={cn(
				"relative flex items-center justify-center overflow-hidden bg-muted",
				props.className,
			)}
		>
			{picture.url && (
				<img
					src={picture.url}
					alt={props.design.name}
					className={cn(
						"absolute inset-0 size-full",
						props.fit === "cover" ? "object-cover" : "object-contain",
					)}
				/>
			)}
			{!props.design.pictureUpdatedAt && (
				<p className="p-2 text-center text-sm text-muted-foreground">No picture yet</p>
			)}
			{picture.failed && (
				<p role="alert" className="relative tile px-2 py-1 text-xs">
					The picture did not load.
				</p>
			)}
		</div>
	)
}
