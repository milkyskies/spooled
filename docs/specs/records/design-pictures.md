# Pictures of a design

The pictures of one design lie in several places. A render is a picture of the model that fabian makes on the machine, and it lives only as a file there. Each marketplace listing of the design holds its own images. The listing page shows each image about 112 pixels wide, and a tap does nothing. The owner cannot look at the pictures of a design together on the phone.

With this feature, the design page gets a Pictures section. It shows the renders of the design and every made image of every listing of the design in one grid. A tap on any picture opens it full screen, where the owner swipes to the next one, zooms with two fingers and saves the file to the phone. The listing page opens the same full-screen view from its thumbnails.

Example from the shop: the kumiko-andon design has two renders and two listings, minne and creema, with five images each. Its Pictures section shows twelve tiles, and the tile of the second minne image says "minne #2".

spooled today keeps one cover picture for each design and the images of each listing. It has no place for renders.

**Status.** the owner decided the first five points under Decision on 2026-12-22, in fabian's room, and fabian decided the upload route on the same day. The work is issue 218 · **Owns.** the renders of a design, the Pictures section and the full-screen viewer · **Needs.** nothing · **Size.** medium

## Decision

Decided by the owner on 2026-12-22:

1. There is no separate gallery page. The design page gets a Pictures section.
2. The section shows every picture of the design in one grid, three to a row at phone width. The pictures are the renders of the design, and the images of every listing of the design, each tagged with its shop and its position in the listing, such as "minne #2".
3. A tap on any picture opens a full-screen viewer. In it the owner swipes left and right to the next picture, zooms with two fingers, saves the picture to the phone and closes the viewer.
4. On the listing page, a tap on an image thumbnail opens the same viewer, in the listing's image order.
5. Renders are listed and removed through the MCP server, and added over HTTP, as the next section says.

Decided by fabian on 2026-12-22: **the way agents add a render** is an upload over HTTP with the same API key the MCP server accepts. Production spooled runs in a Docker container on ceres with no volume mounts, so a tool that reads a path on the server can never see fabian's files. There is no MCP tool that adds a render. The command, with the caption optional:

```
curl -H "Authorization: Bearer $SPOOLED_KEY" -F "file=@/path/to/render.png" -F "caption=Front view" https://<spooled address>/api/designs/<design slug>/renders
```

The file part is named file and the text part is named caption. spooled answers 201 with the render's id, caption, type and size. Without a key it answers 401. A form without a file part is refused with 400, a file over five megabytes with 413 and a file that is not a JPEG, PNG or WebP with 415. The renders of a design are read with ListDesignRenders, and a render is removed with RemoveDesignRender.

Proposed, not yet approved:

- A design holds any number of renders. Each has an optional caption. The grid shows renders first, oldest first, and then the listings' images, in the order the listings are shown and the images in the order of each listing.
- A render is a JPEG, PNG or WebP of at most five megabytes, the same limit as a listing image. The server checks the first bytes of the file and ignores the file's name.
- The phone shows renders and cannot add or remove them.
- The Save button downloads the file to the phone. On Android Chrome it lands in the Downloads folder. The share sheet stays on the listing page's Share button.
- Only made listing images appear. An image that is not made yet has no picture to show.

## Behaviour

1. The owner opens a design on the phone. Under the cover picture stands the Pictures section, a grid of square tiles, three to a row. A tile shows its picture cropped to a square, and its tag sits on the bottom edge: "Render #1" for a render, "minne #2" for a listing image.
2. A tap on a tile opens the viewer over the whole screen, on that picture. The top bar holds a close button, the place in the row ("3 / 9") and a Save button. The bottom shows the picture's name (the caption of a render, the job of a listing image) and its tag.
3. A swipe left shows the next picture and a swipe right the one before. A short slow drag springs back. A quick flick turns the picture even when short. At the first and last picture the drag gives way and springs back.
4. Two fingers zoom in and out. A zoomed picture is dragged with one finger, and the drag stops where the picture's edge meets the screen's edge. Two quick taps zoom in, and two more zoom out. Turning to another picture starts it unzoomed.
5. Save downloads the picture's file. Its name starts with the design's slug and "render" and the number for a render, and with the position, the product's SKU and the job for a listing image, as the listing page's Share button names it.
6. The close button, or the Escape key on a computer, closes the viewer and the design page is as it was. On a computer, arrow buttons and the arrow keys turn the picture.
7. On the listing page, a tap on an image thumbnail opens the viewer on that image, and the swipe runs through the images of that listing in their order. An image that is not made yet has nothing to open.

## Edge cases

| Situation | What happens |
|---|---|
| The design has no renders and no listing images | The section says there are no pictures yet and what will fill it |
| A listing of the design has images that are not made | They are left out of the grid and the viewer |
| A listing of another design | Its images are not shown. Only listings of this design count |
| Two renders have the same file | Both are kept, because a render is a record with its own caption |
| A render is added while the page is open | It shows at the next visit of the page, because the page does not poll |
| A picture fails to load | Its tile says it did not load, and the viewer says so on that slide. The other pictures work |
| A tap on a tile while the pictures are still loading | The viewer opens and the picture fills in when it arrives |
| The owner pinches a picture and lifts one finger | The other finger drags the zoomed picture, or nothing happens at rest |
| The picture is zoomed and the owner swipes | The swipe drags the zoomed picture and does not turn it. At rest the swipe turns it |
| The design is renamed to a new slug | The grid follows the new page address, and the renders stay, because they belong to the design and not to the slug |
| The design is deleted | Its renders go with it |
| A listing image is removed while the viewer is open | The viewer keeps showing the pictures it was opened with until it is closed |

## Errors

| Failure | What the owner or fabian is told | What is kept |
|---|---|---|
| The upload has no key, or a revoked one | The upload answers 401 and says to send a current key | Nothing is stored |
| The upload is not a form with a file part, or the caption is over 200 characters | The upload answers 400 and says what the form needs | Nothing is stored |
| The file is larger than five megabytes | The upload answers 413 and says the limit | Nothing is stored |
| The file is not a JPEG, PNG or WebP | The upload answers 415 and says which types work | Nothing is stored |
| The design is not found | The upload answers 404 and says no design has that slug | Nothing is stored |
| The render id is not found on removal | The tool says the design has no render with that id and to read the ids with the list tool | Nothing changes |
| The list of renders cannot load on the phone | The section says the pictures did not load | The listing images that did load stay |
| The database refuses a write | The tool answers with a failure that names no cause the owner can fix, and the failure is logged | Nothing is stored |

## Alternatives

- **A separate gallery page.** The owner said no. One section on the design page keeps each picture beside the design it belongs to.
- **Share the cover picture's single slot.** A design picture is one cover and cannot hold many renders.
- **Store renders as files on disk.** A database backup would then miss them. Design pictures and listing files already live in the database.
- **Send the bytes through MCP.** A render of several megabytes would pass through the assistant's own context.
- **An MCP tool that reads a path on the server.** It was built first and removed, because the server runs in a container that cannot see fabian's files.
- **Zoom by the browser's own page zoom.** It zooms the whole page and the toolbar with it, and the owner cannot save from it. The viewer handles the gestures itself.

## Consequences

- The database grows with each render, five megabytes at most. A design with a dozen renders holds up to sixty megabytes. Nobody has measured how large fabian's renders are.
- A removed render is gone for good. There is no trash.
- The design page loads every picture of the design when it opens, one request each, and keeps the files in memory until the page closes. A design with many pictures costs data on the phone.
- The viewer is shared, so a later picture place, such as print photos, can open in it too.

## Not in this feature

- A gallery across all designs. The owner said maybe later.
- Adding or removing a render from the phone.
- Reordering the renders, or moving a render into a listing.
- Print photos in the Pictures section: [print-photos](print-photos.md).

## How we know it works

- On Android Chrome at 400 pixels wide, the Pictures section shows the renders and every made listing image of the design, three to a row, each with its tag.
- A tap opens the viewer. A swipe turns the picture, a pinch zooms it, a double tap zooms and unzooms, Save puts the file in Downloads and the close button returns to the page. This needs the phone, because the checks run on a computer cannot swipe with a thumb.
- The tap on a listing page thumbnail opens the same viewer in the listing's image order.
- The curl command above adds a render with and without a caption, the list tool shows it, and the remove tool takes it away. A request without a key, a form without a file, a text file and a file over the limit are refused and store nothing.
- The kumiko-andon design shows at least one uploaded render. This needs fabian to add one.

## Open

- Should the cover picture of the design appear in the Pictures section too? The owner decides.
- Should a render be removable from the phone? The owner decides.
- Is five megabytes enough for a render? fabian decides after he has made some.

## Sources

- spooled: apps/api/src/application/use-case/put-design-picture.ts, apps/api/src/application/use-case/put-listing-image-file.ts, apps/api/src/presentation/mcp/listing-tools.ts, apps/web/src/features/listings/components/image-row.tsx, apps/web/src/features/shared/shrink-picture.ts, docs/specs/records/print-photos.md
