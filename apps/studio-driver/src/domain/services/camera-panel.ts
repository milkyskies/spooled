import { Option } from "effect"
import { PNG } from "pngjs"
import type { CameraState } from "../models/health"
import { labelKey, type Region, sameLabel, type TextLine } from "./screen-text"

export type { Region }

const titled = (lines: ReadonlyArray<TextLine>, title: string) =>
	Option.fromNullishOr(lines.find((line) => sameLabel(line.text, title)))

// The Camera panel runs from its "Camera" title down to the "Printing Progress" title of the panel below it.
const panelBounds = (lines: ReadonlyArray<TextLine>) =>
	Option.all({ camera: titled(lines, "camera"), progress: titled(lines, "printing progress") })

const inPanel = (line: TextLine, camera: TextLine, progress: TextLine) =>
	line.y > camera.y && line.y < progress.y

// While the video plays, Studio draws a "Live" badge on it. Once stopped, the bar under the video says "Video Stopped.". On Linux the panel shows a still captured earlier, badged "Non-live image.", with a play button: it is not playing, so it counts as stopped.
export const readCamera = (lines: ReadonlyArray<TextLine>): CameraState =>
	Option.match(panelBounds(lines), {
		onNone: () => "unknown",
		onSome: ({ camera, progress }) => {
			const panel = lines.filter((line) => inPanel(line, camera, progress))

			if (
				panel.some(
					(line) =>
						/^videostopped\.?$/u.test(labelKey(line.text)) ||
						/^non-?liveimage/u.test(labelKey(line.text)),
				)
			)
				return "stopped"

			if (panel.some((line) => sameLabel(line.text, "live"))) return "playing"

			return "unknown"
		},
	})

// The play and stop button is an unlabelled round icon at the left end of the bar under the video, above the next panel's title. The strip around it is generous; findIconCenter picks the icon out of it.
const buttonStrip = (camera: TextLine, progress: TextLine): Region => ({
	x: Math.max(0, camera.x - camera.height),
	y: Math.max(0, Math.round(progress.y - progress.height * 4.2)),
	width: camera.height * 4,
	height: Math.round(progress.height * 3.4),
})

const luminance = (data: Uint8Array, offset: number) =>
	Math.round(
		0.299 * (data[offset] ?? 0) + 0.587 * (data[offset + 1] ?? 0) + 0.114 * (data[offset + 2] ?? 0),
	)

type Box = { left: number; top: number; right: number; bottom: number }

// Groups the pixels that stand out from the strip's most common shade into connected shapes, in a light theme or a dark one.
const shapes = (png: Uint8Array, region: Region) => {
	const image = PNG.sync.read(Buffer.from(png))
	const left = Math.max(0, region.x)
	const top = Math.max(0, region.y)
	const width = Math.min(image.width, region.x + region.width) - left
	const height = Math.min(image.height, region.y + region.height) - top
	const shade = (x: number, y: number) =>
		luminance(image.data, ((top + y) * image.width + left + x) * 4)
	const counts = new Map<number, number>()

	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) counts.set(shade(x, y), (counts.get(shade(x, y)) ?? 0) + 1)

	const background = [...counts.entries()].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? 0
	const standsOut = (x: number, y: number) => Math.abs(shade(x, y) - background) >= 40
	const seen = new Uint8Array(width * height)
	const found: Array<Box> = []

	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			if (seen[y * width + x] === 1 || !standsOut(x, y)) continue

			const box = { left: x, top: y, right: x, bottom: y }
			const queue = [[x, y]]

			seen[y * width + x] = 1

			for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
				const [px = 0, py = 0] = next

				box.left = Math.min(box.left, px)
				box.top = Math.min(box.top, py)
				box.right = Math.max(box.right, px)
				box.bottom = Math.max(box.bottom, py)

				const neighbours: ReadonlyArray<readonly [number, number]> = [
					[px + 1, py],
					[px - 1, py],
					[px, py + 1],
					[px, py - 1],
				]

				for (const [nx, ny] of neighbours) {
					if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue

					if (seen[ny * width + nx] === 1 || !standsOut(nx, ny)) continue

					seen[ny * width + nx] = 1
					queue.push([nx, ny])
				}
			}

			found.push({
				left: box.left + left,
				top: box.top + top,
				right: box.right + left,
				bottom: box.bottom + top,
			})
		}

	return found
}

// The icon is the leftmost roughly square shape about the size of a line of text. A shape cut by the strip's top edge is the bottom of the video, and the bar's words sit to the icon's right.
const findIcon = (png: Uint8Array, region: Region, textHeight: number) => {
	const icon = shapes(png, region)
		.filter((box) => box.top > region.y)
		.toSorted((a, b) => a.left - b.left)
		.find((box) => {
			const width = box.right - box.left + 1
			const height = box.bottom - box.top + 1

			return (
				height >= textHeight * 0.8 &&
				height <= textHeight * 2.2 &&
				Math.abs(width - height) <= Math.max(width, height) * 0.25
			)
		})

	return Option.map(Option.fromNullishOr(icon), (box) => ({
		x: (box.left + box.right) / 2,
		y: (box.top + box.bottom) / 2,
	}))
}

export const findCameraButton = (lines: ReadonlyArray<TextLine>, png: Uint8Array) =>
	Option.flatMap(panelBounds(lines), ({ camera, progress }) =>
		findIcon(png, buttonStrip(camera, progress), camera.height),
	)
