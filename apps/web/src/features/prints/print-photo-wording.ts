import { problemText } from "@/features/shared/problem-text"
import { PictureUnreadable } from "@/features/shared/shrink-picture"
import { maxPrintPhotos } from "@/models/print-photo"
import { isFailureOf, isRefusedPicture } from "@/services/api/api-failure"

export const photoProblem = (error: unknown): string => {
	if (error instanceof PictureUnreadable) return "The photo cannot be read. Choose another."

	if (isFailureOf(error, "TooManyPrintPhotos")) {
		return `This print already has ${maxPrintPhotos} photos. Remove one to add another.`
	}

	if (isRefusedPicture(error, "too-large")) {
		return "That photo is still larger than 2 MB after shrinking. Choose a smaller one."
	}

	if (isRefusedPicture(error, "wrong-type")) {
		return "That file is not a picture. JPEG, PNG and WebP photos work."
	}

	return `${problemText("The photo was not saved", error)} It is still here.`
}

export const photoCountText = (count: number): string =>
	count === 1 ? "1 photo" : `${count} photos`
