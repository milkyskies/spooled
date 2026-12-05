import { Menu } from "@base-ui/react/menu"
import { useSortable } from "@dnd-kit/react/sortable"
import { useQuery } from "@tanstack/react-query"
import {
	Check,
	ChevronDown,
	CircleHelp,
	Ellipsis,
	GripVertical,
	Pin,
	TriangleAlert,
} from "lucide-react"
import { useId, useState } from "react"
import { useRunChanges } from "@/features/queue/use-run-changes"
import { PlatePicture } from "@/features/shared/components/plate-picture"
import { problemText } from "@/features/shared/problem-text"
import { checkLabels, markOf, unmetChecks, unmetLabels } from "@/features/shared/readiness"
import { Button } from "@/features/shared/ui/button"
import { formatDay, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { QueueEntry } from "@/models/queue-entry"
import { getPlateVersionsQueryOptions } from "@/services/api/plate/get-plate-versions-query-options"
import { usePinQueueEntry } from "@/services/api/queue/use-pin-queue-entry"
import { usePinRunVersion } from "@/services/api/queue/use-pin-run-version"
import { useUpdateQueueEntryStatus } from "@/services/api/queue/use-update-queue-entry"
import { queueRunId } from "../queue-days"
import { lateText, pinText, rowClock } from "../run-plan-wording"
import { slicedAtText } from "../run-version-wording"
import { MarkPrintedDialog } from "./mark-printed-dialog"
import { RunPin } from "./run-pin"
import { RunReadiness } from "./run-readiness"
import { StartButton, StartSheet, StartStatus, useRunStart } from "./run-start"
import { RunTicks } from "./run-ticks"
import { RunVersionLabel } from "./run-version"

// The header and every row share one template, so the columns line up down the day. The queue's own width picks the template, because the Now page gives it different room at each screen width.
export const rowColumns =
	"grid grid-cols-[1.25rem_1.5rem_3rem_minmax(0,1fr)_6rem_8rem_auto] items-center gap-x-2 @3xl:grid-cols-[1.25rem_1.5rem_3rem_minmax(0,1fr)_5rem_6rem_6.5rem_5rem_7.5rem_auto]"

const wideOnly = "hidden @3xl:block"

interface QueueRowProps {
	entry: QueueEntry
	number: number
	index: number
	group: string
}

const dueText = (entry: QueueEntry) => (entry.dueOn ? formatDay(entry.dueOn) : "—")

const purposeText = (entry: QueueEntry) => (entry.orderId ? "order" : entry.purpose)

const timeText = (entry: QueueEntry) =>
	entry.minutes === undefined ? "time unknown" : formatMinutes(entry.minutes)

const readinessHint = (entry: QueueEntry) =>
	entry.readiness === undefined
		? undefined
		: unmetChecks(entry.readiness)
				.map(
					(check) =>
						`${checkLabels[check.kind]}: ${unmetLabels[check.state].toLowerCase()}${check.detail ? `. ${check.detail}` : ""}`,
				)
				.join("\n")

interface ReadinessCellProps {
	entry: QueueEntry
	expanded: boolean
	onToggle: () => void
}

function ReadinessCell(props: ReadinessCellProps) {
	const { entry } = props

	if (entry.status === "printing") {
		return <span className="text-sm font-medium text-live">On the bed</span>
	}

	if (entry.readiness === undefined) return <span />

	const mark = markOf(entry.readiness)
	const ready = mark === "ready"
	const Icon = ready || entry.printAnyway ? Check : mark === "failed" ? TriangleAlert : CircleHelp
	const label = ready ? "Ready" : entry.printAnyway ? "Print anyway" : "Not ready"

	return (
		<button
			type="button"
			title={ready ? undefined : readinessHint(entry)}
			aria-label={`${label}, ${entry.title}. Show the details`}
			aria-expanded={props.expanded}
			onClick={props.onToggle}
			className={cn(
				"flex min-h-9 min-w-0 items-center gap-1.5 rounded-md px-1 text-left text-sm font-medium hover:bg-muted",
				ready && "text-live",
				!ready && !entry.printAnyway && mark === "failed" && "text-late",
			)}
		>
			<Icon aria-hidden className="size-4 shrink-0" />
			<span className="truncate">{label}</span>
		</button>
	)
}

// spooled follows a run through its plate, so only a run without one needs a button to close it.
export const closedByHand = (entry: QueueEntry) => entry.plateId === undefined

interface PrintedButtonProps {
	entry: QueueEntry
	className?: string
}

export function PrintedButton(props: PrintedButtonProps) {
	const updateStatus = useUpdateQueueEntryStatus({ optimistic: true })

	return (
		<Button
			size="sm"
			className={props.className}
			disabled={updateStatus.isPending}
			onClick={() => updateStatus.mutate({ id: props.entry.id, status: "done" })}
		>
			Printed
		</Button>
	)
}

interface RowMenuProps {
	entry: QueueEntry
}

const menuItem =
	"cursor-default rounded-sm px-3 py-2 outline-none data-highlighted:bg-muted data-disabled:opacity-50"

interface VersionItemsProps {
	entry: QueueEntry
	plateId: string
}

// The older versions with a file to print, read only once the menu opens.
function VersionItems(props: VersionItemsProps) {
	const { entry } = props
	const { data: versions } = useQuery(getPlateVersionsQueryOptions(props.plateId))
	const pinVersion = usePinRunVersion()
	const newest = entry.version?.newestNumber
	const older = (versions ?? []).filter(
		(version) => version.slices.length > 0 && newest !== undefined && version.number < newest,
	)

	if (older.length === 0 && entry.pinnedVersionId === undefined) return null

	return (
		<Menu.Group className="flex flex-col border-b pb-1 mb-1">
			<Menu.GroupLabel className="px-3 py-1 text-xs text-muted-foreground">
				Version to print
			</Menu.GroupLabel>
			<Menu.Item
				disabled={pinVersion.isPending || entry.pinnedVersionId === undefined}
				onClick={() => pinVersion.mutate({ id: entry.id, versionId: null })}
				className={menuItem}
			>
				{entry.pinnedVersionId === undefined ? (
					<Check aria-hidden className="mr-1 inline size-3.5" />
				) : null}
				Newest{newest === undefined ? "" : ` (v${newest})`}
			</Menu.Item>
			{older.map((version) => {
				const pinned = entry.pinnedVersionId === version.id
				const slicedAt = version.slices[0]?.slicedAt

				return (
					<Menu.Item
						key={version.id}
						disabled={pinVersion.isPending || pinned}
						onClick={() => pinVersion.mutate({ id: entry.id, versionId: version.id })}
						className={menuItem}
					>
						{pinned ? <Check aria-hidden className="mr-1 inline size-3.5" /> : null}v
						{version.number}
						{slicedAt && (
							<span className="text-muted-foreground"> · sliced {slicedAtText(slicedAt)}</span>
						)}
					</Menu.Item>
				)
			})}
		</Menu.Group>
	)
}

export function RowMenu(props: RowMenuProps) {
	const updateStatus = useUpdateQueueEntryStatus({ optimistic: true })
	const pin = usePinQueueEntry({ optimistic: true })
	const [askingPrinted, setAskingPrinted] = useState(false)
	const [open, setOpen] = useState(false)
	const close = (status: "cancelled" | "done") =>
		updateStatus.mutate({ id: props.entry.id, status })
	const plateId = props.entry.status === "queued" ? props.entry.plateId : undefined

	return (
		<>
			<Menu.Root open={open} onOpenChange={setOpen}>
				<Menu.Trigger
					render={
						<Button
							variant="ghost"
							size="icon"
							disabled={updateStatus.isPending || pin.isPending}
							aria-label={`More for ${props.entry.title}`}
						/>
					}
				>
					<Ellipsis aria-hidden />
				</Menu.Trigger>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4} className="z-50">
						<Menu.Popup className="flex min-w-36 flex-col rounded-md border bg-background p-1 text-sm text-foreground shadow-md outline-none">
							{open && plateId && <VersionItems entry={props.entry} plateId={plateId} />}
							{props.entry.pin && (
								<Menu.Item
									onClick={() => pin.mutate({ id: props.entry.id, pin: null })}
									className="cursor-default rounded-sm px-3 py-2 outline-none data-highlighted:bg-muted"
								>
									Let spooled plan
								</Menu.Item>
							)}
							{!closedByHand(props.entry) && (
								<Menu.Item
									onClick={() => setAskingPrinted(true)}
									className="cursor-default rounded-sm px-3 py-2 outline-none data-highlighted:bg-muted"
								>
									Mark as printed
								</Menu.Item>
							)}
							<Menu.Item
								onClick={() => close("cancelled")}
								className="cursor-default rounded-sm px-3 py-2 outline-none data-highlighted:bg-muted"
							>
								Cancel the run
							</Menu.Item>
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			<MarkPrintedDialog
				entry={props.entry}
				open={askingPrinted}
				onOpenChange={setAskingPrinted}
				onConfirm={() => close("done")}
			/>
		</>
	)
}

// One run as a single line for a desktop screen. Clicking the name opens the row onto everything the card shows: the reasons, print anyway, the ticks and the start question.
export function QueueRow(props: QueueRowProps) {
	const run = useRunChanges(props.entry)
	const entry = run.entry
	const printing = entry.status === "printing"
	const detailsId = useId()
	const [expanded, setExpanded] = useState(false)
	const [asking, setAsking] = useState(false)
	const start = useRunStart(entry)
	const sortable = useSortable({
		id: entry.id,
		index: props.index,
		group: props.group,
		type: props.group,
		accept: props.group,
		disabled: { draggable: printing, droppable: false },
	})

	const askToStart = () => {
		setExpanded(true)
		setAsking(true)
	}

	return (
		<li
			ref={sortable.ref}
			id={queueRunId(entry.id)}
			className={cn(
				"scroll-mt-24 data-selected:ring-2 data-selected:ring-ring",
				"tile",
				entry.late && "border-l-4 border-late",
				expanded && "ring-1 ring-foreground/20",
				sortable.isDragging && "ring-2 ring-ring",
			)}
		>
			<div className={cn(rowColumns, "min-h-16 py-2 pr-2 pl-1")}>
				{/* The handle stays mounted while printing because dnd-kit turns a row without one into a disabled button around its contents. */}
				<button
					type="button"
					ref={sortable.handleRef}
					className={cn(
						"flex h-10 cursor-grab touch-none items-center justify-center text-muted-foreground hover:text-foreground active:cursor-grabbing",
						printing && "invisible",
					)}
					aria-label={`Drag ${entry.title} to pin its place`}
				>
					<GripVertical className="size-4" />
				</button>
				<span className="text-center text-sm font-semibold tabular-nums">{props.number}</span>
				<div className="size-12">
					<PlatePicture plateId={entry.plateId} name={entry.title} size="row" />
				</div>
				<button
					type="button"
					aria-expanded={expanded}
					aria-controls={expanded ? detailsId : undefined}
					onClick={() => setExpanded(!expanded)}
					className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-muted"
				>
					<span className="min-w-0 flex-1">
						<span className="flex min-w-0 items-center gap-1.5 font-medium">
							<span className="truncate">{entry.title}</span>
							{entry.pin && (
								<span title={pinText(entry.pin)} className="shrink-0">
									<Pin aria-hidden className="size-3.5" />
									<span className="sr-only">{pinText(entry.pin)}</span>
								</span>
							)}
						</span>
						<span className="block truncate text-xs text-muted-foreground">
							{entry.designSlug ?? "outside fab"}
							<span className="@3xl:hidden"> · {purposeText(entry)}</span>
						</span>
					</span>
					<ChevronDown
						aria-hidden
						className={cn("size-4 shrink-0 text-muted-foreground", expanded && "rotate-180")}
					/>
				</button>
				<span className={cn(wideOnly, "truncate text-sm")}>{purposeText(entry)}</span>
				<span
					className={cn(wideOnly, "truncate text-sm", entry.late && "font-medium text-late")}
					title={entry.late ? lateText(entry) : undefined}
				>
					{dueText(entry)}
				</span>
				<span className="text-sm tabular-nums">
					<span className="block whitespace-nowrap">
						<span className="text-muted-foreground">{rowClock(entry).start}</span>
						{" – "}
						<span className={cn("font-medium", entry.late && "text-late")}>
							{rowClock(entry).finish}
						</span>
					</span>
					{entry.late && (
						<span className="block truncate text-xs font-medium text-late">{lateText(entry)}</span>
					)}
					<span className="block text-xs text-muted-foreground @3xl:hidden">{timeText(entry)}</span>
				</span>
				<span className={cn(wideOnly, "text-sm tabular-nums")}>{timeText(entry)}</span>
				<ReadinessCell entry={entry} expanded={expanded} onToggle={() => setExpanded(!expanded)} />
				<div className="flex items-center justify-end gap-1">
					{start.startable && !start.busy && (
						<StartButton
							start={start}
							size="sm"
							className="h-8"
							reasonOnHover
							expanded={asking}
							onClick={askToStart}
						/>
					)}
					{closedByHand(entry) && <PrintedButton entry={entry} className="h-8" />}
					<RowMenu entry={entry} />
				</div>
			</div>
			{(entry.version || entry.modelChanged) && (
				<div className={cn(rowColumns, "-mt-2 pr-2 pb-2 pl-1")}>
					<RunVersionLabel entry={entry} className="col-start-4 col-end-[-1] truncate text-xs" />
				</div>
			)}
			{expanded && (
				<div
					id={detailsId}
					className="grid gap-x-6 gap-y-3 border-t px-3 pt-1 pb-3 @3xl:grid-cols-3"
				>
					<div className="-mx-3 min-w-0">
						<RunReadiness entry={entry} onChange={run.change} defaultOpen />
					</div>
					<div className="-mx-3 min-w-0">
						<RunTicks entry={entry} number={props.number} onChange={run.change} defaultOpen />
					</div>
					<div className="flex min-w-0 flex-col gap-2 pt-2">
						<RunPin entry={entry} />
						<StartStatus start={start} />
						{asking && start.startable && start.blockedBy === undefined && (
							<StartSheet entry={entry} onClose={() => setAsking(false)} />
						)}
						{entry.notes && <p className="text-xs text-muted-foreground">{entry.notes}</p>}
					</div>
				</div>
			)}
			{run.failed && (
				<p role="alert" className="px-3 pb-2 text-sm font-medium text-late">
					{problemText("The change was not saved", run.failed)}
				</p>
			)}
		</li>
	)
}
