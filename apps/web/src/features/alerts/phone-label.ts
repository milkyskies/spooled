const systems = [
	[/Android/u, "Android phone"],
	[/iPhone/u, "iPhone"],
	[/iPad/u, "iPad"],
	[/Mac OS X/u, "Mac"],
	[/Windows/u, "Windows computer"],
	[/Linux/u, "Linux computer"],
] as const

// Edge and Samsung Internet also name Chrome, and Chrome also names Safari, so the order matters.
const browsers = [
	[/SamsungBrowser\//u, "Samsung Internet"],
	[/Edg[A]?\//u, "Edge"],
	[/Firefox\//u, "Firefox"],
	[/Chrome\//u, "Chrome"],
	[/Safari\//u, "Safari"],
] as const

const nameIn = (userAgent: string, names: ReadonlyArray<readonly [RegExp, string]>) =>
	names.find(([pattern]) => pattern.test(userAgent))?.[1]

// The name the owner tells this browser apart by in the list of phones.
export const phoneLabel = (userAgent: string) => {
	const system = nameIn(userAgent, systems) ?? "Unknown device"
	const browser = nameIn(userAgent, browsers)

	return browser ? `${system}, ${browser}` : system
}
