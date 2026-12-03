import { CameraOff, Maximize, Minimize, Radio, Square } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useNow } from "@/features/day/use-now"
import { cameraProblemText, offersRetry } from "@/features/now/camera-wording"
import { openFullscreen } from "@/features/now/fullscreen"
import { type CameraMode, useCamera, usePictureUrl } from "@/features/now/use-camera"
import { Button } from "@/features/shared/ui/button"
import { formatAge } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { CameraPicture } from "@/models/camera"

interface PictureProps {
	picture: CameraPicture
	mode: CameraMode
	connected: boolean
}

function Picture(props: PictureProps) {
	const url = usePictureUrl(props.picture)
	const now = useNow(1000)
	const isLive = props.mode.kind === "live"
	const isLost = props.mode.kind === "problem" && props.mode.problem === "lost"
	const isOld = !props.connected || isLost
	const frame = useRef<HTMLDivElement>(null)
	const [isFullscreen, setIsFullscreen] = useState(false)

	useEffect(() => {
		const onChange = () =>
			setIsFullscreen(frame.current !== null && document.fullscreenElement === frame.current)

		document.addEventListener("fullscreenchange", onChange)

		return () => document.removeEventListener("fullscreenchange", onChange)
	}, [])

	const enterFullscreen = () => {
		if (frame.current === null || isFullscreen) return

		openFullscreen(frame.current, screen.orientation).catch(() => {})
	}

	const exitFullscreen = () => {
		document.exitFullscreen().catch(() => {})
	}

	return (
		<div
			ref={frame}
			className={cn(
				"relative overflow-hidden",
				isFullscreen ? "flex items-center justify-center bg-black" : "rounded-md bg-muted",
			)}
		>
			{url && (
				<button
					type="button"
					className="block size-full"
					disabled={!isLive || isFullscreen}
					onClick={enterFullscreen}
					aria-label="Show the live picture full screen"
				>
					<img
						src={url}
						alt="The printer's chamber"
						className={cn(
							isFullscreen ? "size-full object-contain" : "aspect-video w-full object-cover",
							isOld && "opacity-50 grayscale",
						)}
					/>
				</button>
			)}
			{isLive && (
				<Button
					size="icon"
					variant="outline"
					className="absolute top-1.5 right-1.5 bg-background/80"
					onClick={isFullscreen ? exitFullscreen : enterFullscreen}
					aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
				>
					{isFullscreen ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
				</Button>
			)}
			<span className="absolute bottom-1.5 left-1.5 rounded-sm bg-background/80 px-1.5 py-0.5 text-xs">
				{isLive ? "live" : isLost ? "lost" : formatAge(props.picture.takenAt, now)}
			</span>
		</div>
	)
}

interface PrinterCameraProps {
	connected: boolean
}

export function PrinterCamera(props: PrinterCameraProps) {
	const camera = useCamera()
	const mode = camera.mode

	if (mode.kind === "closed" && !props.connected) return null

	return (
		<div className="flex flex-col gap-2">
			{camera.picture && (
				<Picture picture={camera.picture} mode={mode} connected={props.connected} />
			)}
			{mode.kind === "problem" && (
				<div className="flex items-start gap-2 rounded-md bg-late/15 px-3 py-2 text-sm">
					<CameraOff aria-hidden className="mt-0.5 size-4 shrink-0" />
					<p className="min-w-0 flex-1">{cameraProblemText[mode.problem]}</p>
					{offersRetry(mode.problem) && props.connected && (
						<Button size="sm" variant="outline" onClick={camera.watchLive}>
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
						<Button variant="outline" onClick={camera.watchLive}>
							<Radio aria-hidden />
							Watch live
						</Button>
					)}
				</div>
			)}
		</div>
	)
}
