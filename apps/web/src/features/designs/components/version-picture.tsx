import { type ChangeEvent, useRef, useState } from "react"
import { usePlateVersionPicture } from "@/features/designs/use-plate-version-picture"
import { pictureProblem } from "@/features/shared/picture-problem"
import { problemText } from "@/features/shared/problem-text"
import { shrinkPicture } from "@/features/shared/shrink-picture"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import type { PlateVersion } from "@/models/plate-version"
import { useDeletePlateVersionPicture } from "@/services/api/plate/use-delete-plate-version-picture"
import { usePutPlateVersionPicture } from "@/services/api/plate/use-put-plate-version-picture"

const limits = { untouchedBytes: 600 * 1024, longestEdge: 1600 }

interface VersionPictureProps {
	version: PlateVersion
}

export function VersionPicture(props: VersionPictureProps) {
	const { version } = props
	const fileInput = useRef<HTMLInputElement>(null)
	const picture = usePlateVersionPicture(version)
	const [problem, setProblem] = useState<string>()
	const [preparing, setPreparing] = useState(false)
	const put = usePutPlateVersionPicture()
	const remove = useDeletePlateVersionPicture()
	const busy = preparing || put.isPending || remove.isPending

	const upload = async (file: File) => {
		setProblem(undefined)
		setPreparing(true)

		await shrinkPicture(file, limits)
			.then((picture) =>
				put.mutateAsync({ plateId: version.plateId, versionId: version.id, picture }),
			)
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
		remove.mutate(
			{ plateId: version.plateId, versionId: version.id },
			{ onError: (error) => setProblem(problemText("The picture was not removed", error)) },
		)
	}

	return (
		<div className="flex flex-col gap-2">
			{version.hasPicture && (
				<div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-muted">
					{picture.url && (
						<img
							src={picture.url}
							alt={`Preview of version ${version.number}`}
							className="absolute inset-0 size-full object-contain"
						/>
					)}
					{picture.failed && (
						<p role="alert" className="relative tile px-2 py-1 text-xs">
							The picture did not load.
						</p>
					)}
				</div>
			)}
			<Input
				ref={fileInput}
				type="file"
				accept="image/jpeg,image/png,image/webp"
				className="hidden"
				aria-label={`Preview of version ${version.number}`}
				onChange={handleChange}
			/>
			<div className="flex flex-wrap gap-2">
				<Button variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>
					{busy ? "Saving the picture" : version.hasPicture ? "Replace preview" : "Add a preview"}
				</Button>
				{version.hasPicture && (
					<Button variant="ghost" disabled={busy} onClick={removePicture}>
						Remove
					</Button>
				)}
			</div>
			{problem && (
				<p role="alert" className="text-sm font-medium text-late">
					{problem}
				</p>
			)}
		</div>
	)
}
