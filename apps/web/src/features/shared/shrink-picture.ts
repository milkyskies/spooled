const servedTypes = ["image/jpeg", "image/png", "image/webp"]

export interface PictureLimits {
	// A picture of at most this many bytes is sent as it is.
	readonly untouchedBytes: number
	readonly longestEdge: number
}

interface Size {
	readonly width: number
	readonly height: number
}

export const fitWithin = (size: Size, edge: number): Size => {
	const scale = Math.min(1, edge / Math.max(size.width, size.height))

	return {
		width: Math.max(1, Math.round(size.width * scale)),
		height: Math.max(1, Math.round(size.height * scale)),
	}
}

export const keepsAsIs = (
	file: { readonly type: string; readonly size: number },
	limits: PictureLimits,
) => servedTypes.includes(file.type) && file.size <= limits.untouchedBytes

const toJpeg = (canvas: HTMLCanvasElement) =>
	new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new PictureUnreadable())),
			"image/jpeg",
			0.85,
		),
	)

export class PictureUnreadable extends Error {
	override readonly name = "PictureUnreadable"

	constructor() {
		super("The browser cannot read that file as a picture")
	}
}

// A phone photo is larger than the API accepts, so it is redrawn smaller before the upload.
export const shrinkPicture = async (file: File, limits: PictureLimits): Promise<Blob> => {
	if (keepsAsIs(file, limits)) return file

	const bitmap = await createImageBitmap(file).catch(() => Promise.reject(new PictureUnreadable()))
	const size = fitWithin(bitmap, limits.longestEdge)
	const canvas = document.createElement("canvas")
	const context = canvas.getContext("2d")

	if (!context) return Promise.reject(new PictureUnreadable())

	canvas.width = size.width
	canvas.height = size.height

	// JPEG has no transparency, and a see-through PNG would turn black without a fill.
	context.fillStyle = "white"
	context.fillRect(0, 0, size.width, size.height)
	context.drawImage(bitmap, 0, 0, size.width, size.height)
	bitmap.close()

	return toJpeg(canvas)
}
