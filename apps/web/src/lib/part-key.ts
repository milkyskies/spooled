// Leaves room under the API's 100 characters for the number that tells two parts apart.
const longestStem = 90

const slug = (name: string) =>
	name
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/gu, "-")
		.slice(0, longestStem)
		.replace(/^-+|-+$/gu, "")

// The API wants a lasting key for a new part, made here from its name. A name without a Latin letter or a digit gets the fallback.
export const partKey = (name: string, fallback: string, taken: ReadonlyArray<string>): string => {
	const stem = slug(name) || fallback
	const numbered = (number: number): string => {
		const key = number === 1 ? stem : `${stem}-${number}`

		return taken.includes(key) ? numbered(number + 1) : key
	}

	return numbered(1)
}
