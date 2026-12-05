import { AlertDialog } from "@base-ui/react/alert-dialog"
import { Button } from "@/features/shared/ui/button"
import type { QueueEntry } from "@/models/queue-entry"

interface MarkPrintedDialogProps {
	entry: QueueEntry
	open: boolean
	onOpenChange: (open: boolean) => void
	onConfirm: () => void
}

// spooled closes a run itself when it sees the print succeed, so closing one by hand asks first.
export function MarkPrintedDialog(props: MarkPrintedDialogProps) {
	return (
		<AlertDialog.Root open={props.open} onOpenChange={props.onOpenChange}>
			<AlertDialog.Portal>
				<AlertDialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
				<AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 flex w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-md border bg-background p-4 shadow-md">
					<AlertDialog.Title className="type-title">
						Mark {props.entry.title} printed?
					</AlertDialog.Title>
					<AlertDialog.Description className="text-sm text-muted-foreground">
						spooled saw no print for it.
					</AlertDialog.Description>
					<div className="flex justify-end gap-2">
						<AlertDialog.Close render={<Button variant="outline" />}>Keep it</AlertDialog.Close>
						<Button
							onClick={() => {
								props.onOpenChange(false)
								props.onConfirm()
							}}
						>
							Mark as printed
						</Button>
					</div>
				</AlertDialog.Popup>
			</AlertDialog.Portal>
		</AlertDialog.Root>
	)
}
