import { PictureUnreadable } from "@/features/shared/shrink-picture"
import { PictureRefused } from "@/services/api/picture-refused"

export const pictureProblem = (error: unknown, largestMegabytes: number) => {
	if (error instanceof PictureUnreadable) {
		return "This browser cannot read that file. Choose a JPEG, PNG or WebP picture."
	}

	if (error instanceof PictureRefused) {
		return error.reason === "too_large"
			? `That picture is larger than ${largestMegabytes} MB. Choose a smaller one.`
			: "That file is not a JPEG, PNG or WebP picture."
	}

	return "The picture was not saved. Try again."
}
