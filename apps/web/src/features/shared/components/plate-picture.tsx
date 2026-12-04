import { useQuery } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import { getPlatePictureQueryOptions } from "@/services/api/plate/get-plate-picture-query-options"

export type PlatePictureSize = "row" | "rail" | "card" | "large"

interface PlatePictureProps {
	plateId: string | undefined
	name: string
	size: PlatePictureSize
}

const sizeClass: Record<PlatePictureSize, string> = {
	row: "size-12",
	rail: "size-14",
	card: "size-14 sm:size-18",
	large: "size-30",
}

const useObjectUrl = (blob: Blob | undefined) => {
	const [url, setUrl] = useState<string>()

	useEffect(() => {
		if (!blob) return

		const objectUrl = URL.createObjectURL(blob)
		setUrl(objectUrl)

		return () => {
			URL.revokeObjectURL(objectUrl)
			setUrl(undefined)
		}
	}, [blob])

	return url
}

// Bambu Studio's coloured view of the plate from its newest kept sliced file. A plate without one shows nothing, so a card never holds an empty box or a broken image.
export function PlatePicture(props: PlatePictureProps) {
	const picture = useQuery({
		...getPlatePictureQueryOptions(props.plateId ?? ""),
		enabled: props.plateId !== undefined,
	})
	const url = useObjectUrl(props.plateId === undefined ? undefined : picture.data)
	const dialog = useRef<HTMLDialogElement>(null)

	if (!url) return null

	return (
		<>
			<button
				type="button"
				aria-label={`Show the picture of ${props.name} large`}
				onClick={() => dialog.current?.showModal()}
				className={cn(
					"shrink-0 overflow-hidden rounded-md border bg-plate-ground hover:border-foreground",
					sizeClass[props.size],
				)}
			>
				<img src={url} alt={`Plate of ${props.name}`} className="size-full object-contain" />
			</button>
			<dialog
				ref={dialog}
				aria-label={`Picture of ${props.name}`}
				className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-xl border bg-background p-4 text-foreground backdrop:bg-foreground/40"
			>
				<div className="flex flex-col gap-3">
					<p className="type-title break-words">{props.name}</p>
					<img
						src={url}
						alt={`Plate of ${props.name}`}
						className="aspect-square w-full rounded-md bg-plate-ground object-contain"
					/>
					<Button variant="outline" onClick={() => dialog.current?.close()}>
						Close
					</Button>
				</div>
			</dialog>
		</>
	)
}
