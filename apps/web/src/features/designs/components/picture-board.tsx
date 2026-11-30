import { useDesignPicture } from "@/features/designs/use-design-picture"
import { cn } from "@/lib/utils"
import type { Design } from "@/models/design"

interface PictureBoardProps {
	design: Design
	className?: string
}

const pegHoles = {
	backgroundImage:
		"radial-gradient(circle at center, color-mix(in oklch, var(--rail) 65%, transparent) 0 2px, transparent 2.5px)",
	backgroundSize: "20px 20px",
	backgroundPosition: "center",
}

function EmptyPlace() {
	return (
		<p className="flex min-h-16 w-3/5 items-center justify-center border-2 border-dashed border-rail bg-muted p-2 text-center font-heading text-lg font-semibold leading-tight text-muted-foreground">
			No picture yet
		</p>
	)
}

export function PictureBoard(props: PictureBoardProps) {
	const picture = useDesignPicture(props.design)

	return (
		<div
			className={cn(
				"relative flex items-center justify-center overflow-hidden bg-muted",
				props.className,
			)}
			style={pegHoles}
		>
			{picture.url && (
				<img
					src={picture.url}
					alt={props.design.name}
					className="absolute inset-0 size-full object-contain"
				/>
			)}
			{!props.design.pictureUpdatedAt && <EmptyPlace />}
			{picture.failed && (
				<p role="alert" className="bg-ticket px-2 py-1 text-xs text-ticket-foreground">
					The picture did not load.
				</p>
			)}
		</div>
	)
}
