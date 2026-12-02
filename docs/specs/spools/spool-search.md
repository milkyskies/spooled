# Searching the spools

Finding one spool among several dozen is slow when the list is grouped by material. Bambuddy gives its inventory a search box. One text box matches across material, brand, colour name, subtype, notes, storage place and suppliers. A number with a hash in front finds exactly that spool number, because a plain number would also match every spool whose number contains it.

With this feature, the shelf page gets a search box. Example: typing "white" shows every white spool, and typing "elegoo petg" shows only Elegoo's PETG spools. Typing a slot name such as "slot 2" shows the spool in it.

spooled today lists the shelf grouped by material, with no search. The tool that lists spools filters by status and by one filament key only.

**Status.** built (as built below) · **Owns.** what the search matches and how results show · **Needs.** nothing · **Size.** small

## Decision

Proposal: a search box at the top of the shelf page, filtering in the browser from the list already loaded. The shelf holds a few dozen spools, so no server search is needed.

A spool matches when every word typed appears in at least one of: the filament's name, its key, its brand, its material, the colour word from [colour names](colour-names.md), the shop, the notes, or the name of the slot it sits in. All words must match. Case, full-width and half-width letters, and hiragana against katakana are treated as equal. Nothing else is fuzzy.

Empty spools are hidden by default, as on the shelf. A switch includes them.

The assistants get the same text search on the spool listing tool, so a request like "which white spools are open" has a single path.

## Behaviour

1. The owner taps the box and types. The list narrows as each letter arrives.
2. Matching words are highlighted in each result.
3. Results keep the shelf's grouping by material, with groups that have no match hidden.
4. Clearing the box restores the full shelf.
5. A result shows its filament, remaining grams, status and slot, and opens as usual.

## Edge cases

| Situation | What happens |
|---|---|
| Nothing matches | The page says no spool matches, quoting the words, and offers to include empty spools |
| Only empty spools match | The page says so and offers to include them |
| The query is only spaces | Treated as empty |
| A word matches the slot name only | The spool in that slot is shown. A slot with no spool shows nothing |
| Full-width letters or digits are typed | Treated as half-width |
| A katakana filament name is searched in hiragana | Matches |
| A Japanese name is searched by its English maker name | Matches only if that word is stored on the filament. spooled does not translate |
| A colour word is typed | Matches spools whose derived word is that word, plus filaments whose own name holds it |
| The list changes while typing, such as an assistant adds a spool | The new spool appears when the list refreshes, and the box keeps its text |
| Two phones | Each filters its own view |
| The page reloads | The box is empty again, since remembering search text has no value for a short list |
| A very long query | Words beyond the first ten are ignored |
| The list is not loaded | The box is disabled with a loading note |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The spool list cannot be loaded | The usual failed page | Nothing |
| The assistants' search receives an unreadable text | The tool refuses it with the reason | Nothing |

## Alternatives

- **Search on the server.** Needed only for thousands of spools.
- **Filter chips for material and colour instead of text.** Faster to tap, slower to build and cannot name a shop.
- **Exact spool numbers with a hash, as Bambuddy does.** spooled spools have no short number. [spool labels](spool-labels.md) asks whether to add one.
- **Fuzzy matching.** Finds typos and also finds wrong spools.

## Consequences

- Finding a spool takes a few letters.
- The match fields are a list somebody must keep in step when a spool gains a new text field.
- Words in another script match only by what is stored.

## Not in this feature

- Sorting or saved filters.
- Searching filaments with no spool, such as the catalogue of filament settings.
- Searching prints, listings or orders.

## How we know it works

- Typing two words returns only spools that match both.
- A full-width query finds the same spools as its half-width form.
- A colour word finds spools by derived colour.
- The assistant tool and the page agree on the same query.

## As built

- The search runs on the server, in the spool listing, so the page and the assistants use one matcher. The shelf asks for the words 250 ms after the last key.
- Empty spools stay hidden unless Include empty spools is on.
- Nothing matching says so and quotes the words.
- Not built: highlighting the matched words, and the offer to include empty spools when only empty ones match.

## Open

- Should the box remember its text between visits? The proposal says no.
- Should empty spools be searchable by default? The owner decides.

## Sources

- Bambuddy: frontend/src/utils/inventorySearch.ts, CHANGELOG.md (finding a spool by its label number, issue 2978; colour name search, issue 3090)
- spooled: apps/web/src/features/shelf/shelf-groups.ts, apps/web/src/features/shelf/components/shelf.tsx, apps/api/src/application/use-case/list-spools.ts
