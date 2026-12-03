import { useCallback, useEffect, useRef, useState } from "react"
import { type CameraPicture, type CameraProblem, CameraRefused } from "@/models/camera"
import { watchCamera } from "@/services/api/camera/watch-camera"

export type CameraMode =
	| { readonly kind: "closed" }
	| { readonly kind: "stopped" }
	| { readonly kind: "live" }
	| { readonly kind: "problem"; readonly problem: CameraProblem }

const problemOf = (error: unknown): CameraProblem =>
	error instanceof CameraRefused ? error.problem : "lost"

const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError"

export const useCamera = () => {
	const [mode, setMode] = useState<CameraMode>({ kind: "closed" })
	const [picture, setPicture] = useState<CameraPicture>()
	const watching = useRef<AbortController>(undefined)

	const stopWatching = useCallback(() => {
		watching.current?.abort()
		watching.current = undefined
	}, [])

	const watchLive = useCallback(async () => {
		stopWatching()

		const controller = new AbortController()
		watching.current = controller
		setMode({ kind: "live" })

		try {
			await watchCamera(controller.signal, setPicture)

			if (!controller.signal.aborted) setMode({ kind: "problem", problem: "lost" })
		} catch (error) {
			if (controller.signal.aborted || isAbort(error)) return

			setMode({ kind: "problem", problem: problemOf(error) })
		}
	}, [stopWatching])

	const stop = useCallback(() => {
		stopWatching()
		setMode({ kind: "stopped" })
	}, [stopWatching])

	// A locked phone or another app in front stops the video, so the server can let the camera go.
	useEffect(() => {
		const onHidden = () => {
			if (document.visibilityState === "hidden" && watching.current !== undefined) stop()
		}

		document.addEventListener("visibilitychange", onHidden)

		return () => document.removeEventListener("visibilitychange", onHidden)
	}, [stop])

	useEffect(() => stopWatching, [stopWatching])

	return { mode, picture, watchLive, stop }
}

export const usePictureUrl = (picture: CameraPicture | undefined) => {
	const [url, setUrl] = useState<string>()

	useEffect(() => {
		if (!picture) return

		const objectUrl = URL.createObjectURL(picture.blob)
		setUrl(objectUrl)

		return () => URL.revokeObjectURL(objectUrl)
	}, [picture])

	return url
}
