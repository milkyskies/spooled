const marker = 0xff
const startOfImage = 0xd8
const endOfImage = 0xd9
const startOfScan = 0xda

// A broken stream that never closes a picture would otherwise grow the buffer without end.
const maxPictureBytes = 8 * 1024 * 1024

const joined = (first: Uint8Array, second: Uint8Array): Uint8Array => {
	const both = new Uint8Array(first.length + second.length)
	both.set(first)
	both.set(second, first.length)

	return both
}

const findStart = (bytes: Uint8Array, from: number) => {
	for (let at = from; at + 1 < bytes.length; at += 1) {
		if (bytes[at] === marker && bytes[at + 1] === startOfImage) return at
	}

	return -1
}

const segmentLength = (bytes: Uint8Array, at: number) => {
	const high = bytes[at + 2]
	const low = bytes[at + 3]

	return high === undefined || low === undefined ? undefined : (high << 8) | low
}

// Inside the scan the encoder writes 0x00 after every 0xff of picture data, so 0xff 0xd9 there can only be the real end.
const findEndInScan = (bytes: Uint8Array, from: number) => {
	for (let at = from; at + 1 < bytes.length; at += 1) {
		if (bytes[at] !== marker) continue

		if (bytes[at + 1] === endOfImage) return at + 2
	}

	return undefined
}

// The headers before the scan carry their own lengths, so they are skipped whole: a table can hold any byte, an end marker included.
const findEnd = (bytes: Uint8Array, start: number) => {
	let at = start + 2

	while (at + 1 < bytes.length) {
		if (bytes[at] !== marker) return undefined

		const kind = bytes[at + 1]

		if (kind === marker) {
			at += 1
			continue
		}

		if (kind === endOfImage) return at + 2

		const length = segmentLength(bytes, at)

		if (length === undefined) return undefined
		if (kind === startOfScan) return findEndInScan(bytes, at + 2 + length)

		at += 2 + length
	}

	return undefined
}

// Splits the bytes of back-to-back JPEG pictures, which arrive in chunks of any size, into whole pictures.
export const makeJpegSplitter = () => {
	let pending: Uint8Array = new Uint8Array(0)

	return (chunk: Uint8Array): ReadonlyArray<Uint8Array> => {
		pending = joined(pending, chunk)

		const pictures: Array<Uint8Array> = []
		let start = findStart(pending, 0)

		while (start !== -1) {
			const end = findEnd(pending, start)

			if (end === undefined) break

			pictures.push(pending.slice(start, end))
			start = findStart(pending, end)
		}

		pending = start === -1 ? new Uint8Array(0) : pending.slice(start)

		if (pending.length > maxPictureBytes) pending = new Uint8Array(0)

		return pictures
	}
}
