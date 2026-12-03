// A PNG's width and height sit big-endian at bytes 16 to 23, in the IHDR chunk that always comes first.
export const pngSize = (png: Uint8Array) => {
	const view = new DataView(png.buffer, png.byteOffset, png.byteLength)

	return { width: view.getUint32(16), height: view.getUint32(20) }
}
