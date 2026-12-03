import { type CameraPicture, CameraRefused, cameraProblemOf } from "@/models/camera"
import { getCameraWatchCameraUrl } from "@/services/api/_generated/spooled"
import { authorizedFetch } from "@/services/api/api-fetch"
import { makePartReader } from "./multipart-pictures"

const bodyOf = async (response: Response): Promise<unknown> => {
	try {
		return await response.json()
	} catch {
		return undefined
	}
}

// Resolves when the server ends the video, which means the camera stopped. Aborting the signal stops watching.
export const watchCamera = async (
	signal: AbortSignal,
	onPicture: (picture: CameraPicture) => void,
): Promise<void> => {
	const response = await authorizedFetch(getCameraWatchCameraUrl(), { signal })

	if (!response.ok || response.body === null) {
		throw new CameraRefused(cameraProblemOf(await bodyOf(response)))
	}

	const reader = response.body.getReader()
	const read = makePartReader()

	while (true) {
		const { done, value } = await reader.read()

		if (done) return

		for (const part of read(value)) {
			onPicture({
				blob: new Blob([part.bytes], { type: "image/jpeg" }),
				takenAt: part.takenAt ?? new Date(),
			})
		}
	}
}
