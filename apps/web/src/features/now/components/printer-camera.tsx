import { Camera, CameraOff, Radio, Square } from "lucide-react"
import { useNow } from "@/features/day/use-now"
import { cameraProblemText, offersRetry } from "@/features/now/camera-wording"
import { type CameraMode, useCamera, usePictureUrl } from "@/features/now/use-camera"
import { Button } from "@/features/shared/ui/button"
import { formatAge } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { CameraPicture } from "@/models/camera"

interface PictureProps {
	picture: CameraPicture
	mode: CameraMode
	connected: boolean
	onTap: () => void
}

function Picture(props: PictureProps) {
	const url = usePictureUrl(props.picture)
	const now = useNow(1000)
	const isLive = props.mode.kind === "live"
	const isLost = props.mode.kind === "problem" && props.mode.problem === "lost"
	const isOld = !props.connected || isLost

	return (
		<button
			type="button"
			className="relative block w-full overflow-hidden rounded-md bg-muted"
			disabled={!props.connected || isLive}
			onClick={props.onTap}
			aria-label="Take a fresh picture"
		>
			{url && (
				<img
					src={url}
					alt="The printer's chamber"
					className={cn("aspect-video w-full object-cover", isOld && "opacity-50 grayscale")}
				/>
			)}
			<span className="absolute bottom-1.5 left-1.5 rounded-sm bg-background/80 px-1.5 py-0.5 text-xs">
				{isLive ? "live" : isLost ? "lost" : formatAge(props.picture.takenAt, now)}
			</span>
		</button>
	)
}

interface PrinterCameraProps {
	connected: boolean
}

export function PrinterCamera(props: PrinterCameraProps) {
	const camera = useCamera()
	const mode = camera.mode
	const retry =
		mode.kind === "problem" && mode.retry === "live" ? camera.watchLive : camera.takeStill

	if (mode.kind === "closed" && !props.connected) return null

	return (
		<div className="flex flex-col gap-2">
			{camera.picture && (
				<Picture
					picture={camera.picture}
					mode={mode}
					connected={props.connected}
					onTap={camera.takeStill}
				/>
			)}
			{mode.kind === "problem" && (
				<div className="flex items-start gap-2 rounded-md bg-late/15 px-3 py-2 text-sm">
					<CameraOff aria-hidden className="mt-0.5 size-4 shrink-0" />
					<p className="min-w-0 flex-1">{cameraProblemText[mode.problem]}</p>
					{offersRetry(mode.problem) && props.connected && (
						<Button size="sm" variant="outline" onClick={retry}>
							Try again
						</Button>
					)}
				</div>
			)}
			{props.connected && (
				<div className="flex gap-2">
					{mode.kind === "live" ? (
						<Button variant="outline" onClick={camera.stop}>
							<Square aria-hidden />
							Stop
						</Button>
					) : (
						<>
							<Button
								variant="outline"
								disabled={mode.kind === "taking"}
								onClick={camera.takeStill}
							>
								<Camera aria-hidden />
								{mode.kind === "taking" ? "Taking a picture" : "Camera"}
							</Button>
							{camera.picture && (
								<Button variant="outline" onClick={camera.watchLive}>
									<Radio aria-hidden />
									Watch live
								</Button>
							)}
						</>
					)}
				</div>
			)}
		</div>
	)
}
