import { Yen } from "../models/values"

// Costs are kept as exact non-negative fractions, because floating point can land just under half a yen and round the wrong way.
export type Fraction = {
	readonly numerator: bigint
	readonly denominator: bigint
}

const greatestCommonDivisor = (a: bigint, b: bigint): bigint =>
	b === 0n ? a : greatestCommonDivisor(b, a % b)

// Reducing keeps the denominator small when hundreds of jobs are added together.
export const fraction = (numerator: bigint, denominator: bigint): Fraction => {
	const divisor = greatestCommonDivisor(numerator, denominator)

	return { numerator: numerator / divisor, denominator: denominator / divisor }
}

export const zero = fraction(0n, 1n)

export const add = (a: Fraction, b: Fraction): Fraction =>
	fraction(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator)

export const sum = (values: ReadonlyArray<Fraction>): Fraction => values.reduce(add, zero)

export const multiply = (a: Fraction, b: Fraction): Fraction =>
	fraction(a.numerator * b.numerator, a.denominator * b.denominator)

// Reads a number that has at most two decimals as a whole count of hundredths.
export const toHundredths = (value: number): bigint => BigInt(Math.round(value * 100))

export const roundToYen = (value: Fraction): Yen =>
	Yen.make(Number((value.numerator * 2n + value.denominator) / (value.denominator * 2n)))

const remainderOf = (value: Fraction): Fraction =>
	fraction(value.numerator % value.denominator, value.denominator)

// Splits a rounded total over parts so the rounded parts add up to it exactly. Each part is floored, then the yen left over go to the parts with the largest remainders, the earlier part first on a tie.
export const apportion = (parts: ReadonlyArray<Fraction>, total: Yen): ReadonlyArray<Yen> => {
	const floors = parts.map((part) => Number(part.numerator / part.denominator))
	const leftOver = total - floors.reduce((all, floor) => all + floor, 0)
	const winners = new Set(
		parts
			.map((part, index) => ({ index, remainder: remainderOf(part) }))
			.sort(
				(a, b) =>
					Number(
						b.remainder.numerator * a.remainder.denominator -
							a.remainder.numerator * b.remainder.denominator,
					) || a.index - b.index,
			)
			.slice(0, Math.max(leftOver, 0))
			.map(({ index }) => index),
	)

	return floors.map((floor, index) => Yen.make(floor + (winners.has(index) ? 1 : 0)))
}
