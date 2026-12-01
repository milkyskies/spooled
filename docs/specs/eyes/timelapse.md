# Timelapse of a print, and editing it for a listing

A timelapse is a short video of a whole print, made from one picture per layer or per few seconds. The owner sells prints on Japanese marketplaces, and the seller videos the owner summarised in the selling research say photos and video decide whether a listing gets clicked. A twenty-second clip of the shrimp hotel growing on the plate is exactly that kind of video.

The printer can record its own timelapse, and that file stays on the printer. On our X2D it cannot be read. The printer stores prints sent from Bambu Studio in internal memory, nothing reaches outside from there, and there is no USB stick in it. Bambuddy reaches only external storage on port 990, so it would not see our printer's own timelapse either. The printer's report says no card is present.

That leaves spooled recording its own. Bambuddy does it for external cameras only: it takes one frame at each layer change and joins them into a video when the print ends. For the printer's own camera it relies on the printer's video file. For spooled the same method would apply to the X2D camera, because the [camera](camera.md) gives still pictures. Not seen on our X2D: how the video looks when the toolhead is in the frame at every layer.

Today spooled records nothing of the kind.

**Status.** proposed, not built · **Owns.** how a timelapse is recorded, kept and edited, and how a video reaches a listing · **Needs.** the printer connection, the [camera](camera.md) (LAN live view on), and a video program on the server · **Size.** large

## Decision

Proposal: spooled records its own timelapse from camera frames, and offers a small editor for turning it into a listing video.

**Recording.** While a print runs, the server takes a frame from the shared camera connection every few layers, or every 30 seconds when the printer's layer number is not available. Both numbers are mine. Frames are written to disk as they are taken, named after the print. When the print ends, however it ends, a video is made from the frames in the background and attached to the print's record. A failed or cancelled print keeps its video too, because Bambuddy found the video of a failed print is the best way to see what went wrong.

**Editing.** The editor works on the finished video and offers what Bambuddy's does:

- Cut the start and the end.
- Change the speed from 0.25 times to 4 times.
- Add a sound file the owner supplies, with a volume.

It never changes the original until an edit has finished successfully. An edit runs in the background with a progress bar and a Cancel button.

**For a listing.** The edited video is a file the owner can save to the phone or share to the shop's app, the way listing images already work in [the listings screen](../../frontend.md). What shape and length each shop wants is not checked. The research files I read hold no video rule for minne, Creema or Mercari. The owner supplies the sound, so the rights to it are the owner's.

## Behaviour

1. A print starts. If the camera is reachable and recording is on for this plate, spooled starts a recording.
2. The print's page shows "Recording, 143 frames".
3. The print ends. The page shows "Making the video" and then the video, with its length.
4. The owner opens "Edit", drags the cut handles, picks a speed, optionally adds a sound, and taps Save. The edit appears as a second version next to the original.
5. "Share" hands the file to the phone's share sheet. Where the browser cannot share files, it downloads the file.

## Edge cases

| Situation | What happens |
|---|---|
| LAN live view is off or the camera is refused | No recording. The print's page says "no timelapse: camera unreachable". Nothing is retried every layer |
| The owner opens live video during a print | Recording takes the live stream's frame instead of opening a second connection. Bambuddy lost almost all frames of two prints when a live view blocked its capture |
| The chamber is dark | The frames are black. Bambuddy does not switch the light on for timelapse, because the light would flash at every frame. spooled does the same and tells the owner at the end that most frames were dark |
| The server restarts during a print | Frames already on disk stay. Recording continues from the next frame with a gap, marked in the video as a gap, not hidden |
| The printer connection drops for a few minutes | No layer reports arrive, so frames pause. They resume when the connection returns |
| The print is paused | Frames stop. They resume at the next layer change after resuming |
| Print cancelled on the printer's screen | The video is made from the frames so far |
| A second print starts before the first video is finished | Each recording belongs to its print. Bambuddy gave a video to the wrong print in several cases. A video attaches only to the print it was recorded for |
| A print started from Bambu Studio | Recorded like any other. The recording's name comes from the print's own identity, not from the plate |
| Two phones or an assistant start an edit of the same video | One edit at a time. A second request is told "an edit is running" |
| The owner deletes the print while the video is being made | The video is made and then deleted with the print, or dropped half-made. Never left without an owner |
| The disk is full | Recording stops with a message. Frames already taken are kept and the video is made from them |
| Very long print | The video's making time grows. Bambuddy allows half a second per frame, from 5 minutes up to an hour. These are Bambuddy's numbers on a small computer |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| Making the video fails | "The video could not be made. The frames are kept for a day" | Frames, for 24 hours (Bambuddy's period), so a retry can use them |
| An edit fails or is cancelled | "The edit stopped. The original is unchanged" | The original, untouched. No half-made file |
| The video program is missing | "This server cannot make videos" | Frames are not recorded at all |
| Memory runs short while making a video | The video is made with fewer threads and at no more than full high definition | Bambuddy's stitch used 1.2 GiB for 300 frames at full resolution until it limited itself to two threads and 1080p |

## Alternatives

- **Use the printer's own timelapse.** Best picture, since the printer parks the head at each layer, and unreachable here. Reading it needs a USB stick or Bambuddy's open request for internal memory, which has no answer yet.
- **A fixed interval, not layers.** Simple and independent of the layer count, but long prints give thousands of frames, and short prints give a stuttering few.
- **A cheap camera outside the printer.** Cleaner but one more device and a mount.
- **Record only when the owner asks.** Fewer videos and less disk, but the best clips come from prints nobody planned to film.

## Consequences

- Each print leaves a few hundred pictures on disk until the video is made, and a video afterwards. Frames are deleted once the video is made successfully. Videos need a retention rule, which is open.
- The camera connection is used all through a print, so Studio's live view may lose out more often. See [camera](camera.md).
- Listing videos become possible without a separate editing tool.

## Not in this feature

- A single photo saved with a print: [print photos](../records/print-photos.md).
- The rules for listing images, which live in the selling documents of the fab repository.
- Checking the picture for failures: [failure spotting](failure-spotting.md).

## How we know it works

- A fake print of 40 layers makes one video of the right length, attached to the right print.
- A restart in the middle keeps the first frames and marks a gap.
- Two prints in a row never swap videos.
- An edit cancelled at 50 percent leaves the original and no extra file.
- On the real X2D: record one real print with the light on, and look at the frames with the toolhead in them.

## Open

- Does the owner want recording on for every print, or per plate? The owner decides.
- How long are videos kept, and where? The owner decides.
- What video rules do minne, Creema, Mercari and TikTok Shop set? Not checked.
- Is the home server fast enough to make a video of a long print? Not checked.

## Sources

- Bambuddy: backend/app/services/layer_timelapse.py, printer_media.py, backend/app/api/routes/archives.py (the timelapse routes), frontend/src/components/TimelapseEditorModal.tsx, CHANGELOG entries for #2707, #3292, #3481, #3412
- spooled: apps/api/src/infrastructure/printer/bambu-files.ts, docs/frontend.md
- fab repository: docs/making/research/2026-12-01-bambuddy.md, docs/selling/research/2026-11-29-videos.md, docs/selling/research/2026-11-29-listing-images.md
