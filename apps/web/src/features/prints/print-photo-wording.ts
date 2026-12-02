import { PictureUnreadable } from "@/features/shared/shrink-picture"
import { maxPrintPhotos } from "@/models/print-photo"
import { PictureRefused } from "@/services/api/picture-refused"
import { PrintPhotoLimitReached } from "@/services/api/print-job/print-photo-limit-reached"

export const photoProblem = (error: unknown): string => {
	if (error instanceof PictureUnreadable) return "The photo cannot be read. Choose another."

	if (error instanceof PrintPhotoLimitReached) {
		return `This print already has ${maxPrintPhotos} photos. Remove one to add another.`
	}

	if (error instanceof PictureRefused) {
		switch (error.reason) {
			case "too_large":
				return "That photo is still larger than 2 MB after shrinking. Choose a smaller one."
			case "wrong_type":
				return "That file is not a picture. JPEG, PNG and WebP photos work."
			default: {
				const exhaustive: never = error.reason

				return exhaustive
			}
		}
	}

	return "The photo was not saved. It is still here, so try again."
}

export const photoCountText = (count: number): string =>
	count === 1 ? "1 photo" : `${count} photos`
