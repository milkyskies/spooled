import { describe, expect, it } from "vitest"
import { PictureUnreadable } from "@/features/shared/shrink-picture"
import { PictureRefused } from "@/services/api/picture-refused"
import { PrintPhotoLimitReached } from "@/services/api/print-job/print-photo-limit-reached"
import { photoCountText, photoProblem } from "./print-photo-wording"

describe("photoProblem", () => {
	it("names the limit, the size or the types that work", () => {
		expect(photoProblem(new PrintPhotoLimitReached())).toContain("10 photos")
		expect(photoProblem(new PictureRefused("too_large"))).toContain("2 MB")
		expect(photoProblem(new PictureRefused("wrong_type"))).toContain("JPEG, PNG and WebP")
		expect(photoProblem(new PictureUnreadable())).toContain("cannot be read")
	})

	it("says the photo is kept when the save failed for another reason", () => {
		expect(photoProblem(new Error("offline"))).toContain("still here")
	})
})

describe("photoCountText", () => {
	it("counts photos in the singular and the plural", () => {
		expect(photoCountText(1)).toBe("1 photo")
		expect(photoCountText(3)).toBe("3 photos")
	})
})
