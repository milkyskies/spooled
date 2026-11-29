import { Option } from "effect"
import type { PrintFile } from "../../domain/models/finished-print"

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1)

// The printer's file URLs name either its FTP root or the mount point of the USB drive the FTP root serves.
const pathOfUrl = (url: string): Option.Option<string> => {
	const path = url
		.match(/^(?:ftp|file):\/\/(.+)$/u)?.[1]
		?.replace(/^\/?(?:media\/usb\d*|mnt\/sdcard|sdcard)(?=\/)/u, "")

	return Option.fromNullishOr(path).pipe(
		Option.map((found) => (found.startsWith("/") ? found : `/${found}`)),
	)
}

// Where on the printer's drive the sliced file may be, most likely first. An empty list means it is out of reach over FTP.
export const printFilePaths = ({
	url,
	gcodeFile,
	subtaskName,
}: PrintFile): ReadonlyArray<string> => {
	// A named file is the only one tried, because an older file with a similar name would give wrong grams.
	if (Option.isSome(url)) return Option.toArray(pathOfUrl(url.value))

	const fromGcodeFile = Option.toArray(gcodeFile)
		.filter((file) => file.endsWith(".3mf"))
		.map(baseName)
	const fromSubtask = Option.toArray(subtaskName)
		.filter((name) => name !== "" && !name.includes("/"))
		.flatMap((name) => [`${name}.gcode.3mf`, `${name}.3mf`])
	const names = new Set([...fromGcodeFile, ...fromSubtask])

	return Array.from(names).flatMap((name) => [`/${name}`, `/cache/${name}`])
}
