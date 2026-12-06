import { createHash } from "node:crypto"
import { Option, Result } from "effect"
import { XMLParser } from "fast-xml-parser"
import { strFromU8, unzipSync } from "fflate"

const rootRelations = "_rels/.rels"
const defaultRoot = "3D/3dmodel.model"
const modelEntry = /\.model$/iu
const identity = "1 0 0 0 1 0 0 0 1 0 0 0"

const parser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: "",
	removeNSPrefix: true,
	parseAttributeValue: false,
	isArray: (name) =>
		["object", "component", "item", "vertex", "triangle", "Relationship"].includes(name),
})

type Attributes = Readonly<Record<string, string | undefined>>

type Mesh = {
	readonly vertices?: { readonly vertex?: ReadonlyArray<Attributes> }
	readonly triangles?: { readonly triangle?: ReadonlyArray<Attributes> }
}

type ModelObject = Attributes & {
	readonly mesh?: Mesh
	readonly components?: { readonly component?: ReadonlyArray<Attributes> }
}

type ModelDocument = {
	readonly model?: {
		readonly resources?: { readonly object?: ReadonlyArray<ModelObject> }
		readonly build?: { readonly item?: ReadonlyArray<Attributes> }
	}
}

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex")

const entryPath = (path: string) => path.replace(/^\//u, "")

// Numbers are compared as numbers, so "6.30" and "6.3" are one coordinate.
const number = (text: string | undefined) => String(Number(text ?? "0"))

const transformOf = (attributes: Attributes) =>
	(attributes.transform ?? identity).trim().split(/\s+/u).map(number).join(" ")

const meshText = (mesh: Mesh) => {
	const vertices = (mesh.vertices?.vertex ?? []).map(
		(vertex) => `${number(vertex.x)} ${number(vertex.y)} ${number(vertex.z)}`,
	)
	const triangles = (mesh.triangles?.triangle ?? []).map(
		(triangle) => `${triangle.v1} ${triangle.v2} ${triangle.v3}`,
	)

	return `v\n${vertices.join("\n")}\nt\n${triangles.join("\n")}`
}

const parsed = <A>(text: string): Result.Result<A, string> =>
	Result.try({ try: () => parser.parse(text), catch: () => "its model could not be read" })

const rootOf = (entries: Readonly<Record<string, Uint8Array>>) => {
	const relations = entries[rootRelations]

	if (relations === undefined) return Result.succeed(defaultRoot)

	return Result.map(
		parsed<{ Relationships?: { Relationship?: ReadonlyArray<Attributes> } }>(strFromU8(relations)),
		(document) => {
			const target = (document.Relationships?.Relationship ?? []).find((relation) =>
				(relation.Type ?? "").endsWith("/3dmodel"),
			)?.Target

			return target === undefined ? defaultRoot : entryPath(target)
		},
	)
}

// The hash of one object's shape: its mesh, or its parts each with its place inside the object. Parts are sorted, so their order in the file does not count.
const objectHash = (
	documents: ReadonlyMap<string, ModelDocument>,
	path: string,
	id: string,
	seen: ReadonlySet<string>,
): Result.Result<string, string> => {
	const key = `${path}#${id}`

	if (seen.has(key)) return Result.fail(`object ${id} contains itself`)

	const object = (documents.get(path)?.model?.resources?.object ?? []).find(
		(candidate) => candidate.id === id,
	)

	if (object === undefined) return Result.fail(`object ${id} in ${path} is missing`)

	if (object.mesh !== undefined) return Result.succeed(sha256(meshText(object.mesh)))

	const components = object.components?.component ?? []

	if (components.length === 0) return Result.fail(`object ${id} has no mesh`)

	const parts = Result.all(
		components.map((component) => {
			const childPath = component.path === undefined ? path : entryPath(component.path)

			return Result.map(
				objectHash(documents, childPath, component.objectid ?? "", new Set([...seen, key])),
				(child) => `${transformOf(component)}\n${child}`,
			)
		}),
	)

	return Result.map(parts, (texts) => sha256(texts.toSorted().join("\n")))
}

const documentsOf = (entries: Readonly<Record<string, Uint8Array>>) =>
	Result.map(
		Result.all(
			Object.entries(entries)
				.filter(([name]) => modelEntry.test(name))
				.map(([name, data]) =>
					Result.map(
						parsed<ModelDocument>(strFromU8(data)),
						(document) => [name, document] as const,
					),
				),
		),
		(documents) => new Map<string, ModelDocument>(documents),
	)

// The fingerprint of the model inside a 3MF: the meshes of the objects on its build plate, each with its parts in place. Where an object stands on the plate, its build item transform, is left out, so moving or turning a part on the plate keeps the fingerprint. Objects are sorted and counted once, so their order and the number of copies do not count. A failure holds the reason.
export const modelFingerprint = (bytes: Uint8Array): Result.Result<string, string> => {
	const entries = Option.getOrUndefined(Option.liftThrowable(() => unzipSync(bytes))())

	if (entries === undefined) return Result.fail("it is not a zip archive")

	return Result.gen(function* () {
		const documents = yield* documentsOf(entries)
		const root = yield* rootOf(entries)
		const items = documents.get(root)?.model?.build?.item ?? []

		if (items.length === 0) return yield* Result.fail("it has no objects on its build plate")

		const objects = yield* Result.all(
			items.map((item) =>
				objectHash(
					documents,
					item.path === undefined ? root : entryPath(item.path),
					item.objectid ?? "",
					new Set(),
				),
			),
		)

		return sha256([...new Set(objects)].toSorted().join("\n"))
	})
}
