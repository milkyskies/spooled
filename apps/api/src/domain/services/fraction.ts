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
