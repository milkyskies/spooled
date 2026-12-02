interface StorageManagerLike {
	readonly persist?: () => Promise<boolean>
}

// Chrome may evict the stored API key of a rarely used site under storage pressure, which would sign the installed app out.
export const requestPersistentStorage = async (
	storage: StorageManagerLike | undefined,
): Promise<boolean> => {
	if (!storage?.persist) return false

	try {
		return await storage.persist()
	} catch {
		return false
	}
}
