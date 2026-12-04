import { type ChangeEvent, useRef, useState } from "react"
import { PictureBoard } from "@/features/designs/components/picture-board"
import { pictureProblem } from "@/features/shared/picture-problem"
import { problemText } from "@/features/shared/problem-text"
import { shrinkPicture } from "@/features/shared/shrink-picture"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import { cn } from "@/lib/utils"
import type { Design } from "@/models/design"
import { useDeleteDesignPicture } from "@/services/api/design/use-delete-design-picture"
import { usePutDesignPicture } from "@/services/api/design/use-put-design-picture"

const limits = { untouchedBytes: 600 * 1024, longestEdge: 1600 }

interface PictureEditorProps {
	design: Design
	pictureClassName?: string
}

export function PictureEditor(props: PictureEditorProps) {
	const fileInput = useRef<HTMLInputElement>(null)
	const [problem, setProblem] = useState<string>()
	const [preparing, setPreparing] = useState(false)
	const [confirming, setConfirming] = useState(false)
	const put = usePutDesignPicture()
	const remove = useDeleteDesignPicture()

	const hasPicture = props.design.pictureUpdatedAt !== undefined
	const busy = preparing || put.isPending || remove.isPending

	const upload = async (file: File) => {
		setProblem(undefined)
		setConfirming(false)
		setPreparing(true)

		await shrinkPicture(file, limits)
			.then((picture) => put.mutateAsync({ slug: props.design.slug, picture }))
			.catch((error: unknown) => setProblem(pictureProblem(error, 2)))
			.finally(() => setPreparing(false))
	}

	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0]

		if (file) void upload(file)

		// The browser fires no change for the same file twice, so a retry needs an empty input.
		event.target.value = ""
	}

	const removePicture = () => {
		setProblem(undefined)
		remove.mutate(props.design.slug, {
			onSuccess: () => setConfirming(false),
			onError: (error) => setProblem(problemText("The picture was not removed", error)),
		})
	}

	return (
		<div className="flex flex-col">
			<PictureBoard
				design={props.design}
				fit="contain"
				className={cn("border-b", props.pictureClassName ?? "aspect-[4/3]")}
			/>
			<div className="flex flex-col gap-2 p-3">
				<Input
					ref={fileInput}
					type="file"
					accept="image/jpeg,image/png,image/webp"
					className="hidden"
					aria-label={`Picture of ${props.design.name}`}
					onChange={handleChange}
				/>
				{confirming ? (
					<div className="flex flex-col gap-2">
						<p className="text-sm">Remove this picture? It cannot be brought back.</p>
						<div className="grid grid-cols-2 gap-2">
							<Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
								Keep
							</Button>
							<Button variant="destructive" disabled={busy} onClick={removePicture}>
								Remove
							</Button>
						</div>
					</div>
				) : (
					<div className="flex flex-wrap gap-2">
						<Button
							variant="outline"
							className="flex-1"
							disabled={busy}
							onClick={() => fileInput.current?.click()}
						>
							{busy ? "Saving the picture" : hasPicture ? "Replace picture" : "Add a picture"}
						</Button>
						{hasPicture && (
							<Button variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
								Remove
							</Button>
						)}
					</div>
				)}
				{problem && (
					<p role="alert" className="text-sm font-medium text-late">
						{problem}
					</p>
				)}
			</div>
		</div>
	)
}
