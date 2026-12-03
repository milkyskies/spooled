import { useNavigate } from "@tanstack/react-router"
import { Pencil } from "lucide-react"
import { useState } from "react"
import { PartForm } from "@/features/shared/components/part-form"
import { TextField } from "@/features/shared/components/text-field"
import { Button } from "@/features/shared/ui/button"
import type { Design } from "@/models/design"
import { failureText } from "@/models/failure"
import { failureOfError, isConflict } from "@/services/api/api-failure"
import { useRenameDesign } from "@/services/api/design/use-rename-design"

interface RenameDesignProps {
	design: Design
}

interface RenameFormProps extends RenameDesignProps {
	onClose: () => void
}

const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/u

const problemOf = (error: Error | null): string | undefined => {
	if (!error) return undefined

	return isConflict(error)
		? "Another design has this slug."
		: `The design was not renamed. ${failureText(failureOfError(error))}`
}

function RenameForm(props: RenameFormProps) {
	const navigate = useNavigate()
	const rename = useRenameDesign((newSlug) => {
		void navigate({ to: "/designs/$slug", params: { slug: newSlug }, replace: true })
	})
	const [name, setName] = useState(props.design.name)
	const [slug, setSlug] = useState(props.design.slug)

	const trimmedName = name.trim()
	const changed = trimmedName !== props.design.name || slug !== props.design.slug
	const complete = Boolean(trimmedName) && slugPattern.test(slug) && changed

	const submit = () => {
		rename.mutate(
			{
				slug: props.design.slug,
				...(trimmedName !== props.design.name && { name: trimmedName }),
				...(slug !== props.design.slug && { newSlug: slug }),
			},
			{ onSuccess: props.onClose },
		)
	}

	return (
		<PartForm
			label="Rename the design"
			submitLabel="Rename"
			busy={rename.isPending}
			complete={complete}
			problem={problemOf(rename.error)}
			onSubmit={submit}
			onCancel={props.onClose}
		>
			<TextField
				label="Name"
				autoFocus
				value={name}
				disabled={rename.isPending}
				onChange={setName}
			/>
			<TextField
				label="Slug"
				value={slug}
				hint="Lowercase words joined by hyphens. It is the folder name under projects/ in the fab repository, so rename that folder to match. The old slug keeps finding the design."
				disabled={rename.isPending}
				onChange={setSlug}
			/>
		</PartForm>
	)
}

export function RenameDesign(props: RenameDesignProps) {
	const [open, setOpen] = useState(false)

	if (open) {
		return (
			<div className="px-3 pb-3">
				<RenameForm design={props.design} onClose={() => setOpen(false)} />
			</div>
		)
	}

	return (
		<div className="px-3 pb-2">
			<Button variant="outline" onClick={() => setOpen(true)}>
				<Pencil aria-hidden />
				Rename
			</Button>
		</div>
	)
}
