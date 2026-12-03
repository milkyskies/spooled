interface FullscreenTarget {
	requestFullscreen(): Promise<void>
}

interface OrientationLock {
	lock?(orientation: "landscape"): Promise<void>
}

export const openFullscreen = async (target: FullscreenTarget, orientation?: OrientationLock) => {
	await target.requestFullscreen()

	// Most desktop browsers and iOS refuse an orientation lock, and the picture still fills the screen without one.
	try {
		await orientation?.lock?.("landscape")
	} catch {}
}
