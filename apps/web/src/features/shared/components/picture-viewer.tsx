import { ChevronLeft, ChevronRight, Download, X } from "lucide-react"
import { useEffect, useRef } from "react"
import { downloadFile } from "@/features/shared/picture-file"
import type { View } from "@/features/shared/picture-gesture"
import { usePictureGestures } from "@/features/shared/use-picture-gestures"
import { usePictureUrl } from "@/features/shared/use-picture-url"
import type { ViewerPicture } from "@/features/shared/viewer-picture"
import { cn } from "@/lib/utils"

interface PictureViewerProps {
	pictures: ReadonlyArray<ViewerPicture>
	index: number
	onIndex: (index: number) => void
	onClose: () => void
}

interface SlideProps {
	picture: ViewerPicture
	position: number
	active: boolean
	view: View
	animated: boolean
}

function Slide(props: SlideProps) {
	const { picture, active, view } = props
	const file = usePictureUrl(picture.file)

	return (
		<div
			className="absolute top-0 flex h-full w-full items-center justify-center"
			style={{ left: `${props.position * 100}%` }}
		>
			{file.url && (
				<img
					src={file.url}
					alt={picture.label}
					draggable={false}
					className={cn(
						"max-h-full max-w-full select-none object-contain",
						props.animated && "transition-transform duration-200",
					)}
					style={
						active
							? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }
							: undefined
					}
				/>
			)}
			{file.failed && (
				<p role="alert" className="rounded-md bg-white/15 px-3 py-2 text-sm text-white">
					The picture did not load.
				</p>
			)}
		</div>
	)
}

function SaveButton(props: { picture: ViewerPicture }) {
	const { picture } = props
	const { blob } = usePictureUrl(picture.file)

	return (
		<button
			type="button"
			disabled={!blob}
			onClick={() =>
				blob && downloadFile(new File([blob], picture.fileName, { type: picture.contentType }))
			}
			className="flex min-h-11 items-center gap-2 rounded-md bg-white/15 px-4 text-sm font-medium text-white disabled:opacity-50"
		>
			<Download aria-hidden className="size-4" />
			Save
			<span className="sr-only"> {picture.label} to this device</span>
		</button>
	)
}

// Covers the screen. Swipe for the next picture, pinch or double-tap to zoom, Save keeps the file on the device.
export function PictureViewer(props: PictureViewerProps) {
	const { pictures, index, onIndex, onClose } = props
	const gestures = usePictureGestures({ index, count: pictures.length, onIndex })
	const closeButton = useRef<HTMLButtonElement>(null)
	const picture = pictures[index]
	const { reset } = gestures

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new picture starts unzoomed.
	useEffect(() => reset(), [index])

	useEffect(() => {
		const before = document.body.style.overflow

		document.body.style.overflow = "hidden"
		closeButton.current?.focus()

		return () => {
			document.body.style.overflow = before
		}
	}, [])

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose()
			if (event.key === "ArrowLeft" && index > 0) onIndex(index - 1)
			if (event.key === "ArrowRight" && index < pictures.length - 1) onIndex(index + 1)
		}

		window.addEventListener("keydown", onKey)

		return () => window.removeEventListener("keydown", onKey)
	}, [index, pictures.length, onIndex, onClose])

	if (!picture) return null

	return (
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Pictures"
			className="fixed inset-0 z-[60] flex flex-col bg-black text-white"
		>
			<div className="relative z-10 flex items-center justify-between gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
				<button
					ref={closeButton}
					type="button"
					onClick={onClose}
					aria-label="Close"
					className="flex size-11 items-center justify-center rounded-md bg-white/15"
				>
					<X aria-hidden className="size-5" />
				</button>
				<p className="text-sm tabular-nums" aria-live="polite">
					{index + 1} / {pictures.length}
				</p>
				<SaveButton key={picture.key} picture={picture} />
			</div>
			<div
				className="relative min-h-0 flex-1 touch-none overflow-hidden select-none"
				{...gestures.handlers}
			>
				<div
					className={cn(
						"absolute inset-0",
						!gestures.dragging && "transition-transform duration-200",
					)}
					style={{ transform: `translateX(calc(${-index * 100}% + ${gestures.dragX}px))` }}
				>
					{pictures.map((entry, position) =>
						Math.abs(position - index) <= 1 ? (
							<Slide
								key={entry.key}
								picture={entry}
								position={position}
								active={position === index}
								view={gestures.view}
								animated={!gestures.dragging}
							/>
						) : null,
					)}
				</div>
				{index > 0 && (
					<button
						type="button"
						aria-label="Previous picture"
						onClick={() => onIndex(index - 1)}
						className="absolute top-1/2 left-2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 sm:flex"
						onPointerDown={(event) => event.stopPropagation()}
					>
						<ChevronLeft aria-hidden />
					</button>
				)}
				{index < pictures.length - 1 && (
					<button
						type="button"
						aria-label="Next picture"
						onClick={() => onIndex(index + 1)}
						className="absolute top-1/2 right-2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 sm:flex"
						onPointerDown={(event) => event.stopPropagation()}
					>
						<ChevronRight aria-hidden />
					</button>
				)}
			</div>
			<div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
				<p className="text-sm font-medium wrap-anywhere">{picture.label}</p>
				<p className="text-xs text-white/70">{picture.tag}</p>
			</div>
		</div>
	)
}
