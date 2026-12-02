export class PrintPhotoLimitReached extends Error {
	override readonly name = "PrintPhotoLimitReached"

	constructor() {
		super("The print already holds the most photos")
	}
}
