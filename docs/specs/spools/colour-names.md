# Names for colours

A printer reports a colour as six hex digits. A person says grey-blue. Bambuddy keeps a catalogue of Bambu's own colours, with names by product line, and names an unlabelled slot after the nearest Bambu colour when it is close enough. It also needs care: the same white is "Jade White" in one Bambu line and "Ivory White" in another, and a colour set on the printer's screen can differ from Studio's by a step or two.

With this feature, spooled puts a colour word beside any colour it only knows by its hex. Example: slot 3 reports 5B6579 and no spool is chosen. The strip says "slot 3: blue-grey, about like your Elegoo PETG slate". The owner can then recognise the slot without reading digits.

spooled today holds each filament's hex and shows a swatch, and the filament has a name written by the owner, such as the maker's colour name. Nothing turns a bare hex into words. spooled already measures how far apart two colours are, for matching a slot to a filament, and accepts a nearest colour under a difference of 20 that leads the runner-up by 10.

**Status.** built (as built below) · **Owns.** how a colour gets a name · **Needs.** nothing · **Size.** small

## Decision

Proposal: names are worked out for display and never stored. Two sources are used in order.

1. **The owner's own filaments.** If a filament's colour is near enough, using spooled's existing threshold, the slot is described with that filament's name.
2. **A short list of plain colour words.** About thirty words, such as red, orange, navy, blue-grey, beige and dark grey, written once for spooled. The nearest word is used. Each has a Japanese and an English form, and the app shows one language.

Bambuddy's catalogue of Bambu's colours is not ported. The owner's filaments are not Bambu's, and the catalogue's licence and names would need their own check. If the owner buys Bambu filament, the catalogue becomes a third source.

## Behaviour

1. A slot with no chosen spool shows its reported colour as a swatch and a name. The name says "like" when it comes from the owner's filament and "about" when it is a plain word.
2. When the printer asks which spool a slot holds, each candidate is shown by its filament name and its colour word.
3. A filament with only a hex, such as one created by an assistant, shows a colour word beside its swatch.
4. The word for a colour never changes the filament's stored data.

## Edge cases

| Situation | What happens |
|---|---|
| The reported colour has no colour at all (clear) | Shown as no colour. spooled stores nothing for it today, and the strip says so |
| The colour is very dark or very light | Black, white and the greys have their own words and a looser rule, since a hue means nothing there |
| Two of the owner's filaments are equally near | No filament name is given. The plain word is used |
| The nearest filament is far | The plain word is used, with "about" |
| The filament has flecks, such as marble | The base colour is named, and the card says "with flecks" |
| A multi-colour spool | The printer reports one colour. Only that one is named. Bambuddy had the same limit and found it misleading |
| The screen's colour differs a little from Studio | The word is the same for small differences, because words are coarse |
| The filament's hex is changed | The name follows on the next view, since it is derived |
| The app language changes | Words change with it |
| Two filaments of the same name | The card adds the material to tell them apart. Bambuddy disambiguated repeated names in the same way |
| A hex that is not six digits | No name, no error |
| Two phones view the slot | Both derive the same name |
| The printer is offline | The last reported colour is named, marked as last seen |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| A colour cannot be named | The swatch alone, nothing else | Nothing |
| The word list cannot load | The swatch alone | Nothing |

## Alternatives

- **Port Bambuddy's catalogue.** Right for a Bambu shop, and wrong for this one.
- **A name field on every filament.** The filament's own name already carries the maker's colour name. A second field drifts from it.
- **Ask an assistant to name each colour.** Works once and is not repeatable.
- **Only the swatch.** Simple, and fails when two nearby shades must be told apart in a list.

## Consequences

- Nothing new is stored, so nothing can be wrong in the books.
- A word list the owner may dislike must be edited in the code by a builder.
- Names are approximations. The swatch remains the exact colour.

## Not in this feature

- Searching by colour word: [spool search](spool-search.md) uses these words.
- Matching a slot to a spool: today's matching is unchanged.
- Colour measured from a photo: the fab repository has its own tool for that.

## How we know it works

- A hex near one of the owner's filaments is named after it.
- A hex far from all is given a plain word, in the chosen language.
- Black, white and greys get their words.
- A clear tray shows no colour.

## As built

- English words only, 27 of them, chosen by the builder. The nearest by colour distance is used.
- `GET /api/colour-names` gives the names. The shelf shows the word beside the maker on a spool card, and the Now strip and the asked slots show the name of a slot with no chosen spool.
- A flecked filament adds " with flecks".
- Not built: the tray colour "clear", marking a name as last seen when the printer is offline, and adding the material to tell two same-named filaments apart.

## Open

- Japanese or English words, or both side by side? English only is built. The owner decides.
- Which words should the list have? The first list of 27 is the builder's, and the owner reviews it.
- Will the owner buy Bambu filament? Not known. If so, add the catalogue.

## Sources

- Bambuddy: backend/app/services/color_catalog_lookup.py, frontend/src/utils/colors.ts, CHANGELOG.md (closest Bambu colour, issue 3279, colour names by product line)
- spooled: apps/api/src/domain/services/colour-distance.ts, apps/api/src/domain/services/match-tray.ts, apps/web/src/features/now/components/ams-strip.tsx
