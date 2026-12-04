# Photos of a print

A finished print that came out well, or badly, is worth a picture. The photo of a good run can become a marketplace image later. The photo of a failed run shows what went wrong long after the plate is cleared. Bambuddy keeps photos on each archived print. It takes them from the printer's camera or from the phone, and a phone photo is the only choice when the camera port is closed.

With this feature, the owner takes a photo on the phone and attaches it to a recorded print. Several photos can sit on one print. The print shows them under its result, and a failed print shows them next to its failure reason.

spooled has pictures for designs and for listings, and both are uploaded from the phone and shrunk in the browser first. A recorded print has no photo today. On our X2D the camera port refuses connections until LAN live view is on, so the printer cannot supply the photo yet.

**Status.** proposed and built as written, the owner has not approved it and has not tried it on the phone · **Owns.** which photos belong to a print and how they are stored · **Needs.** nothing · **Size.** small

## Decision

Proposal: the owner attaches photos to a recorded print from the phone, up to ten per print. The browser shrinks each photo before sending, with the same limits as a design picture. The server checks the first bytes of the file, never the type the phone claims, and keeps the photo with the print. Photos from the printer's camera belong to [camera](../eyes/camera.md), and only after that spec exists.

Ten is a proposal. Bambuddy sets no limit at all, and its upload checks only the file name's ending.

The assistants Claude, Moss and Muse cannot add photos. Image bytes travel over HTTP only, as for listing images, so an assistant can read how many photos a print has and nothing more.

## Behaviour

1. The owner opens a recorded print on the phone and taps Add photo.
2. The phone offers its camera or its photo library.
3. The browser redraws every photo, large or small. Redrawing drops the location and camera details that phone photos carry. A design picture under the size limit is sent untouched today, so this feature changes that step for print photos.
4. The photo uploads and appears on the print, newest last.
5. Tapping a photo opens it large. A Remove button, with a question first, deletes it.

A print with photos shows a small count on its row in the print list, so the owner can tell which prints have pictures.

## Edge cases

| Situation | What happens |
|---|---|
| The photo is larger than the limit after shrinking | The upload is refused with the limit named. Nothing is stored |
| The file is not a picture, or is a type the server does not serve | The upload is refused and says which types work |
| The print already has ten photos | The Add button says the limit is reached and offers Remove |
| The upload is tapped twice | Two photos are stored, because spooled cannot tell a repeat from a second photo. The owner removes one |
| Two phones add photos to one print at once | Both photos are kept |
| The connection drops during the upload | The phone shows the failure and keeps the photo on screen so the owner can try again. Nothing half-stored remains |
| spooled restarts during the upload | The upload fails the same way. The server keeps only whole photos |
| The print is reported by the printer a minute after the owner wanted to add a photo | The Add button appears when the print is recorded. Until then the owner has nothing to attach to |
| The print was started from Studio | Same as any print. Photos attach to the recorded print, however it started |
| A print is recorded twice by mistake | Each record has its own photos. Merging is not part of this feature |
| The owner removes a photo while another phone shows it | The other phone's picture disappears at its next refresh. Opening it says it is gone |
| The print has a failure reason | The photos show beside it, so a reason and its picture stay together |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The browser cannot read the file as a picture | The photo cannot be read, choose another | Nothing changes |
| The server is unreachable | The upload failed and the photo is still on screen | The photo stays in the browser until the owner leaves the page |
| The database refuses the write | The photo was not saved, try again | Nothing is stored |

## Alternatives

- **One photo per print, like a design.** Simple, but a failed print often needs a photo of each side.
- **Photos only from the printer's camera.** Needs a camera route that nobody has tested on this printer ([camera](../eyes/camera.md)). Developer Mode stays off, so the route is LAN Only Liveview or Studio's Camera panel.
- **Store files on disk.** Then a database backup no longer holds the photos. A design picture already lives in the database, and ten shrunk photos per print is small for one owner.
- **Attach photos to the plate instead of the run.** Then a failed run and a good run of the same plate would share pictures.

## Consequences

- The database grows with each photo. At two megabytes the most, and ten per print, one print can hold twenty megabytes. Nobody has measured how large the owner's photos are after shrinking.
- A removed photo is gone for good. There is no trash.
- The next step, using a print photo as a listing image, becomes possible without a second upload.

## Not in this feature

- Photos taken by the printer's camera: [camera](../eyes/camera.md).
- A timelapse video: [timelapse](../eyes/timelapse.md).
- Copying a print photo into a listing's images.
- Reading a measurement from a photo.

## How we know it works

- A photo of a few megabytes from the phone arrives shrunk and shows on the print.
- A file renamed to end in a picture type, with other contents, is refused.
- A removed photo is gone on a second phone after a refresh.
- A failed print with two photos shows both beside its reason.

## Open

- Is ten photos enough? The owner decides.
- Should a photo be copyable into a listing's images from the print? The owner decides, after this works.
- Should the print list show a thumbnail of the newest photo? The owner decides.

## Sources

- Bambuddy: backend/app/api/routes/archives.py (photo upload, read and delete), backend/app/models/print_log.py, CHANGELOG.md (finish photos and plates, the QR photo fallback)
- spooled: apps/api/src/application/use-case/put-design-picture.ts, apps/api/src/domain/models/design-picture.ts, apps/web/src/features/shared/shrink-picture.ts, docs/data-model-phase-2.md (part M)
