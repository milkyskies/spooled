import { problemText } from "@/features/shared/problem-text"
import { PictureUnreadable } from "@/features/shared/shrink-picture"
import { isRefusedPicture } from "@/services/api/api-failure"

export const pictureProblem = (error: unknown, largestMegabytes: number) => {
	if (error instanceof PictureUnreadable) {
		return "This browser cannot read that file. Choose a JPEG, PNG or WebP picture."
	}

	if (isRefusedPicture(error, "too-large")) {
		return `That picture is larger than ${largestMegabytes} MB. Choose a smaller one.`
	}

	if (isRefusedPicture(error, "wrong-type")) return "That file is not a JPEG, PNG or WebP picture."

	return problemText("The picture was not saved", error)
}
