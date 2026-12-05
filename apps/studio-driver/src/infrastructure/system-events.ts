import { Duration, Effect, Layer, Option, Schedule } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { type PermissionMissing, permissionMissing } from "../domain/models/failure"
import { AppControls, type Checkbox, type Frame } from "../domain/services/app-controls"
import { DriverError, type DriverFault } from "../domain/services/cua-driver"
import { runProcess } from "./run-process"

// System Events addresses the process by pid, so no script names Studio. Arguments travel as argv, never spliced into the script, so a quote in a label cannot break it.
const processOf = "first process whose unix id is ((item 1 of argv) as integer)"

const menuTarget = `
	set target to menu bar item (item 2 of argv) of menu bar 1 of proc
	repeat with i from 3 to count of argv
		set target to menu item (item i of argv) of menu 1 of target
	end repeat`

const pressMenuScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	${menuTarget}
	click target
end tell
end run`

const hasMenuScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	try
		${menuTarget}
		return exists target
	on error
		return false
	end try
end tell
end run`

// cua-driver's tree leaves out a checkbox's value, so the ticks are read here. Studio draws each checkbox's label as the static text that follows it.
const checkboxesScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	set theWindow to window (item 2 of argv) of proc
	set kinds to (get class of every UI element of theWindow)
	set theValues to (get value of every UI element of theWindow)
	set out to ""
	set n to count of kinds
	repeat with i from 1 to n
		if item i of kinds is checkbox then
			set label to ""
			if i < n then
				if item (i + 1) of kinds is static text then
					try
						set label to (item (i + 1) of theValues) as text
					end try
				end if
			end if
			set out to out & ((item i of theValues) as text) & tab & label & linefeed
		end if
	end repeat
	return out
end tell
end run`

// entire contents walks every element of the window, a web area's included, which takes a few seconds on the Device tab. A repeat straight over entire contents runs no times, so the list is stored first. Reading each button's title as well made the walk four times slower, and Studio's slot buttons carry their label in the description, so the title is not read. An element without a description fails its comparison, so each one is read inside try.
const buttonFramesScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	set theWindow to window (item 2 of argv) of proc
	set origin to position of theWindow
	set out to ""
	set everything to entire contents of theWindow
	repeat with e in everything
		try
			if role of e is "AXButton" then
				if (description of e) is (item 3 of argv) then
					set p to position of e
					set s to size of e
					set out to out & ((item 1 of p) - (item 1 of origin)) & tab & ((item 2 of p) - (item 2 of origin)) & tab & (item 1 of s) & tab & (item 2 of s) & linefeed
				end if
			end if
		end try
	end repeat
	return out
end tell
end run`

const toggleScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	click checkbox ((item 3 of argv) as integer) of window (item 2 of argv) of proc
end tell
end run`

const closeScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	click (first button of window (item 2 of argv) of proc whose subrole is "AXCloseButton")
end tell
end run`

// The macOS file panel. Its list is an outline whose rows hold the file name in a text field.
const panel = `splitter group 1 of window "Open" of proc`
const fileList = `outline 1 of scroll area 1 of splitter group 1 of ${panel}`

const openPanelScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	if not (exists window "Open" of proc) then return ""
	set out to (value of pop up button 1 of ${panel}) & linefeed
	set names to (get value of text field 1 of UI element 1 of rows of ${fileList})
	repeat with i from 1 to count of names
		set shown to item i of names
		if shown is not missing value then set out to out & shown & linefeed
	end repeat
	return out
end tell
end run`

const chooseFileScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	set names to (get value of text field 1 of UI element 1 of rows of ${fileList})
	repeat with i from 1 to count of names
		if (item i of names) is (item 2 of argv) then
			select row i of ${fileList}
			repeat 15 times
				if enabled of button "Open" of ${panel} then
					click button "Open" of ${panel}
					return true
				end if
				delay 0.2
			end repeat
			return false
		end if
	end repeat
	return false
end tell
end run`

const cancelPanelScript = `on run argv
tell application "System Events"
	set proc to ${processOf}
	if exists window "Open" of proc then click button "Cancel" of ${panel}
end tell
end run`

const lines = (text: string) => text.split("\n").filter((line) => line !== "")

export const parseCheckboxes = (output: string): ReadonlyArray<Checkbox> =>
	lines(output).map((line) => {
		const [value = "", label = ""] = line.split("\t")

		return { label: label.trim(), ticked: value.trim() === "1" }
	})

export const parseFrames = (output: string): ReadonlyArray<Frame> =>
	lines(output).flatMap((line) => {
		const [x = Number.NaN, y = Number.NaN, width = Number.NaN, height = Number.NaN] = line
			.split("\t")
			.map(Number)

		return [x, y, width, height].every(Number.isFinite) ? [{ x, y, width, height }] : []
	})

// macOS checks the program that started the driver, not osascript: bun under the launchd agent, or the terminal app when the driver runs from a terminal.
const launcher = (program: string) =>
	`It checks the program that started the driver: ${program} under its launchd agent, or the terminal app when it runs from a terminal`

export const permissionFailure = (
	stderr: string,
	program: string,
): Option.Option<PermissionMissing> => {
	if (/assistive access|-25211/u.test(stderr))
		return Option.some(
			permissionMissing(
				`macOS does not give the Studio driver Accessibility, so it cannot read or press Studio's menus. ${launcher(program)}`,
				`In System Settings > Privacy & Security > Accessibility, click +, press Command-Shift-G, enter ${program}, click Open, and switch it on`,
				{ osascript: stderr },
			),
		)

	if (/-1743|not authori[sz]ed to send Apple events/iu.test(stderr))
		return Option.some(
			permissionMissing(
				`macOS does not let the Studio driver control System Events, so it cannot read or press Studio's menus. ${launcher(program)}`,
				`In System Settings > Privacy & Security > Automation, open the entry for ${program} and switch on System Events`,
				{ osascript: stderr },
			),
		)

	return Option.none()
}

// Studio rebuilds its menus now and then, and a script that lands in that moment cannot find the item.
const transientRetry = { schedule: Schedule.spaced("500 millis"), times: 2 }

// Walking the Device tab's entire contents, the slowest script, takes a few seconds.
const scriptLimit = Duration.seconds(15)

export const SystemEventsLive = Layer.effect(
	AppControls,
	Effect.gen(function* () {
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

		const run = (what: string, script: string, args: ReadonlyArray<string | number>) =>
			runProcess("/usr/bin/osascript", ["-e", script, ...args.map(String)], scriptLimit).pipe(
				Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
				Effect.flatMap((output): Effect.Effect<string, DriverFault> => {
					const stderr = output.stderr.trim()

					if (output.exitCode === 0) return Effect.succeed(output.stdout.trim())

					return Option.match(permissionFailure(stderr, process.execPath), {
						onNone: () => Effect.fail(new DriverError({ reason: `${what} failed: ${stderr}` })),
						onSome: (denied) => Effect.fail(denied),
					})
				}),
				Effect.retry({ ...transientRetry, while: (error) => error._tag === "DriverError" }),
			)

		return AppControls.of({
			pressMenuItem: (pid, path) =>
				run(`The menu item ${path.join(" > ")}`, pressMenuScript, [pid, ...path]).pipe(
					Effect.asVoid,
				),
			hasMenuItems: (pid, paths) =>
				Effect.forEach(paths, (path) =>
					run(`Looking for ${path.join(" > ")}`, hasMenuScript, [pid, ...path]).pipe(
						Effect.map((answer) => answer === "true"),
					),
				).pipe(Effect.map((found) => found.every(Boolean))),
			checkboxes: (pid, windowTitle) =>
				run(`Reading the checkboxes of ${windowTitle}`, checkboxesScript, [pid, windowTitle]).pipe(
					Effect.map(parseCheckboxes),
				),
			toggleCheckbox: (pid, windowTitle, position) =>
				run(`Clicking checkbox ${position + 1} of ${windowTitle}`, toggleScript, [
					pid,
					windowTitle,
					position + 1,
				]).pipe(Effect.asVoid),
			buttonFrames: (pid, windowTitle, label) =>
				run(`Finding the button ${label} in ${windowTitle}`, buttonFramesScript, [
					pid,
					windowTitle,
					label,
				]).pipe(Effect.map(parseFrames)),
			closeWindow: (pid, windowTitle) =>
				run(`Closing ${windowTitle}`, closeScript, [pid, windowTitle]).pipe(Effect.asVoid),
			// The Mac's Device page shows every slot at any window size Studio allows.
			fitWindow: () => Effect.void,
			openPanel: (pid) =>
				run("Reading the file panel", openPanelScript, [pid]).pipe(
					Effect.map((output) => {
						const [folder, ...files] = lines(output)

						return Option.map(Option.fromNullishOr(folder), (shown) => ({
							folder: shown,
							files,
						}))
					}),
				),
			chooseFile: (pid, fileName) =>
				run(`Choosing ${fileName} in the file panel`, chooseFileScript, [pid, fileName]).pipe(
					Effect.map((answer) => answer === "true"),
				),
			cancelOpenPanel: (pid) =>
				run("Cancelling the file panel", cancelPanelScript, [pid]).pipe(Effect.asVoid),
			// The Mac's window list shows the Send print job dialog and Escape closes it, so these fail loudly if a backend gate is wrong.
			namedWindows: () => linuxOnly("namedWindows"),
			revealWindow: () => linuxOnly("revealWindow"),
			closeBox: () => linuxOnly("closeBox"),
		})
	}),
)

const linuxOnly = (name: string) =>
	Effect.fail(new DriverError({ reason: `AppControls.${name} is Linux only` }))
