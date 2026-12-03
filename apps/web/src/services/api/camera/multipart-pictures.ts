export interface PicturePart {
	readonly bytes: Uint8Array<ArrayBuffer>
	readonly takenAt: Date | undefined
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const headerEnd = encoder.encode("\r\n\r\n")

const joined = (first: Uint8Array, second: Uint8Array): Uint8Array<ArrayBuffer> => {
	const both = new Uint8Array(first.length + second.length)
	both.set(first)
	both.set(second, first.length)

	return both
}

const indexOf = (bytes: Uint8Array, wanted: Uint8Array) => {
	for (let at = 0; at + wanted.length <= bytes.length; at += 1) {
		if (wanted.every((byte, offset) => bytes[at + offset] === byte)) return at
	}

	return -1
}

const headerValue = (headers: string, name: string) =>
	headers
		.split("\r\n")
		.map((line) => line.split(":"))
		.find(([key]) => key?.trim().toLowerCase() === name)
		?.slice(1)
		.join(":")
		.trim()

// Reads the parts of the server's multipart/x-mixed-replace video, which arrive in chunks of any size. Every part names its length, so a picture can hold any byte.
export const makePartReader = () => {
	let pending = new Uint8Array(0)

	return (chunk: Uint8Array): ReadonlyArray<PicturePart> => {
		pending = joined(pending, chunk)

		const parts: Array<PicturePart> = []

		while (true) {
			const end = indexOf(pending, headerEnd)

			if (end === -1) break

			const headers = decoder.decode(pending.subarray(0, end))
			const length = Number(headerValue(headers, "content-length"))
			const bodyStart = end + headerEnd.length

			if (!Number.isInteger(length) || length < 0) {
				pending = pending.slice(bodyStart)
				continue
			}

			if (pending.length < bodyStart + length) break

			const takenAt = headerValue(headers, "x-taken-at")
			parts.push({
				bytes: pending.slice(bodyStart, bodyStart + length),
				takenAt: takenAt === undefined ? undefined : new Date(takenAt),
			})
			pending = pending.slice(bodyStart + length)
		}

		return parts
	}
}
