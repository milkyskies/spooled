export class PictureRefused extends Error {
	override readonly name = "PictureRefused"

	constructor(readonly reason: "too_large" | "wrong_type") {
		super(`The API refused the picture: ${reason}`)
	}
}
