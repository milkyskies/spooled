export const moved = <Item>(items: ReadonlyArray<Item>, from: number, to: number) => {
	const item = items[from]

	if (item === undefined || to < 0 || to >= items.length) return items

	return items.toSpliced(from, 1).toSpliced(to, 0, item)
}
