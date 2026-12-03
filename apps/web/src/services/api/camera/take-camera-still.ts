import { type CameraPicture, CameraRefused, cameraProblemOf } from "@/models/camera"
import { cameraTakeCameraStill } from "@/services/api/_generated/spooled"

export const takenAtOf = (headers: Headers) => {
	const stated = headers.get("x-taken-at")

	return stated === null ? new Date() : new Date(stated)
}

export const takeCameraStill = async (): Promise<CameraPicture> => {
	const response = await cameraTakeCameraStill()

	if (response.status === 200) return { blob: response.data, takenAt: takenAtOf(response.headers) }

	throw new CameraRefused(cameraProblemOf(response.data))
}
