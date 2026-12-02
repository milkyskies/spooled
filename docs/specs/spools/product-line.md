# Product lines

A filament in spooled is one colour of one product. ELEGOO's high-speed PETG in black and the same PETG in white are two filaments, with the keys elegoo-rapid-petg-black and elegoo-rapid-petg-white. Nothing in spooled says the two are the same plastic.

fab's joint check needs to know. On 2 December 2026 the owner wanted to reprint the banto mount's hook test piece in white ELEGOO high-speed PETG, while the real holder prints in black. The check refused the test piece as another plastic. The owner's rule is that the same product in another colour is the same plastic and counts.

With this feature, every filament carries a product line, such as elegoo-rapid-petg, shared by every colour of that product. fab reads the line from the filament list and compares lines instead of keys.

**Status.** built (as built below) · **Owns.** what a product line is and how it is set · **Needs.** nothing · **Size.** small

## Decision

The owner decided that one product as the maker sells it is one line, whatever its colour. A product line is written like a filament key: lowercase words joined by hyphens.

Every filament has a line. A line is a label and not a record of its own: two filaments share a line when they hold the same words. Nothing checks that a line has more than one filament.

## Behaviour

1. A new filament is recorded with its line. Claude and the assistants give it through the tool that creates a filament, and the REST API refuses a filament without one.
2. The shelf shows the line under each filament's brand. A pencil beside it opens a box where the owner changes the line and saves it.
3. The tool that corrects a filament and the REST API can change the line. The key, the Studio identifier and the rolls stay as they are.
4. Every answer that lists or returns a filament carries its line, so fab's filament list can read it.

## Edge cases

| Situation | What happens |
|---|---|
| A filament from before this feature | Its line is its own key until someone sets the real one. It counts as a plastic of its own, as it did before |
| A line is written with capitals or spaces | Refused, as a key would be |
| Two makers' products are given one line by mistake | spooled stores it. The joint check then counts them as one plastic. The line shows on the shelf, so the owner can see it |
| A colour is filled with glitter, glow powder or carbon fibre | The owner's default is still one line per product as the maker sells it. A separate line is a choice made per filament |
| A filament is renamed | The line does not change |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The line on the shelf cannot be saved | "The product line was not saved. Try again." | The old line |
| A tool or the REST API gets a line that is not lowercase words joined by hyphens | The request is refused with the expected shape | Nothing changes |

## Alternatives

- **A product table with colours under it.** Cleaner, and much more work for one comparison. A label serves the joint check now and can become a table later.
- **Derive the line from the key by dropping the colour.** Keys do not all end in a colour, so the guess would be wrong for some filaments.
- **Compare brand and material.** Two products of one maker in one material, such as a plain PETG and a high-speed PETG, would count as one plastic.

## Consequences

- fab's joint check can keep a test piece valid across colours of one product.
- Each new filament needs its line chosen. A wrong line makes the joint check too lenient or too strict.
- The lines of the filaments from before this feature have to be set once, through the tool that corrects a filament.

## Not in this feature

- The joint check itself, which lives in fab.
- Grouping the shelf by line.
- A list of known lines to pick from.

## How we know it works

- A filament created with a line returns it, and the filament list shows it.
- A correction changes the line and keeps the key.
- A filament without a line, or with a line in capitals, is refused.
- The migration gives every existing filament its own key as its line.
- The owner changes a line on the shelf from a phone.

## As built

- The database fills every existing filament's line with its key. The real lines are set after the deploy through the tool that corrects a filament.
- The shelf shows "Line" and the line under the brand, with a pencil that opens the edit box.

## Open

- Does a filled colour, such as glow or carbon fibre, ever need its own line? The owner decides per filament, and the default is one line per product.

## Sources

- spooled: apps/api/src/domain/models/filament.ts, apps/api/src/presentation/mcp/catalogue-tools.ts, apps/web/src/features/shelf/components/filament-row.tsx
- fab: tools/print/joints.py, tools/print/filaments.py
