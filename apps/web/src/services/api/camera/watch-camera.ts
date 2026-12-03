import type { CameraPicture } from "@/models/camera"
import { failureOfAnswer } from "@/models/failure"
import { getCameraWatchCameraUrl } from "@/services/api/_generated/spooled"
import { ApiFailure } from "@/services/api/api-failure"
import { authorizedFetch } from "@/services/api/api-fetch"
import { makePartReader } from "./multipart-pictures"

const bodyOf = (response: Response): Promise<unknown> => response.json().catch(() => undefined)

// Resolves when the server ends the video, which means the camera stopped. Aborting the signal stops watching.
export const watchCamera = async (
	signal: AbortSignal,
	onPicture: (picture: CameraPicture) => void,
): Promise<void> => {
	const response = await authorizedFetch(getCameraWatchCameraUrl(), { signal })

	if (!response.ok || response.body === null) {
		const failure = failureOfAnswer(response.status, await bodyOf(response))

		return Promise.reject(new ApiFailure(response.status, failure))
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
