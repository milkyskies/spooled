import { useSuspenseQuery } from "@tanstack/react-query"
import { type ChangeEvent, useEffect, useRef, useState } from "react"
import { photoCountText, photoProblem } from "@/features/prints/print-photo-wording"
import { usePrintPhotoUrl } from "@/features/prints/use-print-photo-url"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { shrinkPicture } from "@/features/shared/shrink-picture"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import { canRetry } from "@/models/failure"
import { maxPrintPhotos, printPhotoLimits } from "@/models/print-photo"
import { failureOfError } from "@/services/api/api-failure"
import { getPrintPhotosQueryOptions } from "@/services/api/print-job/get-print-photos-query-options"
import { useAddPrintPhoto } from "@/services/api/print-job/use-add-print-photo"
import { useRemovePrintPhoto } from "@/services/api/print-job/use-remove-print-photo"

interface PrintPhotosProps {
	id: string
}

interface PhotoViewProps {
	id: string
	photoId: string
	fit: "cover" | "contain"
}

function PhotoView(props: PhotoViewProps) {
	const photo = usePrintPhotoUrl(props.id, props.photoId)

	return (
		<div className="relative size-full bg-muted">
			{photo.url && (
				<img
					src={photo.url}
					alt={props.fit === "cover" ? "" : "Taken of this print"}
					className={`absolute inset-0 size-full ${props.fit === "cover" ? "object-cover" : "object-contain"}`}
				/>
			)}
			{photo.failed && (
				<p role="alert" className="relative p-2 text-xs">
					The photo did not load.
				</p>
			)}
		</div>
	)
}

interface Waiting {
	readonly photo: Blob
	readonly url: string
}

export function PrintPhotos(props: PrintPhotosProps) {
	const { data: photos } = useSuspenseQuery(getPrintPhotosQueryOptions(props.id))
	const fileInput = useRef<HTMLInputElement>(null)
	const add = useAddPrintPhoto()
	const remove = useRemovePrintPhoto()
	const [preparing, setPreparing] = useState(false)
	const [waiting, setWaiting] = useState<Waiting>()
	const [problem, setProblem] = useState<string>()
	const [openId, setOpenId] = useState<string>()
	const [confirming, setConfirming] = useState(false)

	const full = photos.length >= maxPrintPhotos
	const busy = preparing || add.isPending || remove.isPending
	const opened = photos.find((photo) => photo.id === openId)

	useEffect(() => {
		if (!waiting) return

		return () => URL.revokeObjectURL(waiting.url)
	}, [waiting])

	const send = async (photo: Blob) => {
		setProblem(undefined)

		await add.mutateAsync({ id: props.id, photo }).then(
			() => setWaiting(undefined),
			(error: unknown) => setProblem(photoProblem(error)),
		)
	}

	const take = async (file: File) => {
		setProblem(undefined)
		setPreparing(true)

		await shrinkPicture(file, printPhotoLimits)
			.then((photo) => {
				setWaiting({ photo, url: URL.createObjectURL(photo) })

				return send(photo)
			})
			.catch((error: unknown) => setProblem(photoProblem(error)))
			.finally(() => setPreparing(false))
	}

	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0]

		if (file) void take(file)

		// The browser fires no change for the same file twice, so a retry needs an empty input.
		event.target.value = ""
	}

	const open = (photoId: string) => {
		setConfirming(false)
		setOpenId(openId === photoId ? undefined : photoId)
	}

	const removeOpened = (photoId: string) => {
		setProblem(undefined)
		remove.mutate(
			{ id: props.id, photoId },
			{
				onSuccess: () => {
					setConfirming(false)
					setOpenId(undefined)
				},
				onError: (error) => setProblem(problemText("The photo was not removed", error)),
			},
		)
	}

	return (
		<Panel title="Photos" aside={`${photos.length} of ${maxPrintPhotos}`}>
			<Input
				ref={fileInput}
				type="file"
				accept="image/jpeg,image/png,image/webp"
				className="hidden"
				aria-label="Add a photo of this print"
				onChange={handleChange}
			/>
			{photos.length === 0 && !waiting && (
				<p className="text-sm text-muted-foreground">No photos yet</p>
			)}
			{(photos.length > 0 || waiting) && (
				<ul className="grid grid-cols-3 gap-2 @xl:grid-cols-4">
					{photos.map((photo) => (
						<li key={photo.id}>
							<button
								type="button"
								aria-pressed={photo.id === openId}
								aria-label="Open this photo"
								onClick={() => open(photo.id)}
								className="block aspect-square w-full overflow-hidden rounded-md border -outline-offset-2 aria-pressed:border-foreground"
							>
								<PhotoView id={props.id} photoId={photo.id} fit="cover" />
							</button>
						</li>
					))}
					{waiting && (
						<li>
							<div className="relative aspect-square w-full overflow-hidden rounded-md border bg-muted">
								<img
									src={waiting.url}
									alt="Waiting to be saved"
									className="absolute inset-0 size-full object-cover opacity-60"
								/>
							</div>
						</li>
					)}
				</ul>
			)}
			{opened && (
				<div className="flex flex-col gap-2">
					<div className="aspect-[4/3] w-full overflow-hidden rounded-md border">
						<PhotoView id={props.id} photoId={opened.id} fit="contain" />
					</div>
					{confirming ? (
						<div className="flex flex-col gap-2">
							<p className="text-sm">Remove this photo? It cannot be brought back.</p>
							<div className="grid grid-cols-2 gap-2">
								<Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
									Keep
								</Button>
								<Button
									variant="destructive"
									disabled={busy}
									onClick={() => removeOpened(opened.id)}
								>
									Remove
								</Button>
							</div>
						</div>
					) : (
						<div className="grid grid-cols-2 gap-2">
							<Button variant="outline" onClick={() => setOpenId(undefined)}>
								Close
							</Button>
							<Button variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
								Remove
							</Button>
						</div>
					)}
				</div>
			)}
			{waiting && problem ? (
				<div className="flex flex-col gap-2">
					<p role="alert" className="text-sm font-medium text-late">
						{problem}
					</p>
					<div className="grid grid-cols-2 gap-2">
						<Button variant="outline" disabled={busy} onClick={() => setWaiting(undefined)}>
							Discard
						</Button>
						{(add.error === null || canRetry(failureOfError(add.error))) && (
							<Button disabled={busy} onClick={() => void send(waiting.photo)}>
								Try again
							</Button>
						)}
					</div>
				</div>
			) : (
				<div className="flex flex-col gap-2">
					<Button
						variant="outline"
						disabled={busy || full}
						onClick={() => fileInput.current?.click()}
					>
						{busy ? "Saving the photo" : "Add photo"}
					</Button>
					{full && (
						<p className="text-sm text-muted-foreground">
							{photoCountText(maxPrintPhotos)} is the most. Open one and remove it to add another.
						</p>
					)}
					{problem && (
						<p role="alert" className="text-sm font-medium text-late">
							{problem}
						</p>
					)}
				</div>
			)}
		</Panel>
	)
}
