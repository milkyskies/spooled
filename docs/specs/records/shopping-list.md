# Shopping list

The owner buys small things for the shop all the time: cable ties, sponges, zip bags, magnets. Most come from the 100-yen shop, and the rest from Amazon, a drugstore or a hardware store. The assistants notice what is missing while they work, but until now they had nowhere to write it down except a message the owner had to remember.

The shopping list is one list that every assistant and the owner add to, and the owner buys from. Moss sees the build plate needs wiping and adds "Kitchen sponges ×3, to wipe the build plate, 100-yen shop". Muse adds "Magnets 6×2 mm ×2, for the shrimp hotel lids, 100-yen shop". In the shop, the owner opens Shopping on the phone, sees the 100-yen shop items together, and taps each one as it goes into the basket.

The Tools page already had a small shopping box: every supply marked Low or Out. That box is gone. A supply that goes Low or Out now puts itself on this list, so there is one shopping list.

**Status.** built · **Owns.** what to buy, where, why, and how a bought item reaches Money and Tools · **Needs.** nothing · **Size.** medium

## Decision

The owner decided:

- One shopping list that every assistant can add to easily, and the owner buys from.
- Where to buy is free text the adder writes. The 100-yen shop is not a domain feature: there is no list or type of shops.
- An item carries what, how many, why in one line, where, an optional product link, an optional design it is for, who added it and when, and a state: needed, bought or dropped.
- Adding a name that is already needed, ignoring capitals, adds the count and the reason to that item instead of making a second one.
- Bought asks for nothing more. An optional price records an expense the same way RecordExpense does, so Money stays right.
- Bought and dropped items stay in a "Bought recently" list for 14 days.
- A supply marked Low or Out goes on the list, with where taken from the supply's notes or left blank, and why set to Low or Out. Marking it Have again drops its item unless the item was bought. Buying the item sets the supply to Have. Tools keeps one line that links to Shopping.

Proposed, and built that way:

- The first adder's where stays when a second adder merges into the item. The link and the design are filled in only if the item had none.
- A reason already on the item, ignoring capitals, is not repeated. New reasons join with a semicolon.
- Putting a bought item back on the list deletes the expense its price recorded, and sets its supply back to the level it had before the purchase: Out stays Out, Low stays Low.
- A second Bought on an item already bought changes nothing, so a double tap is harmless.
- Where for a supply's item is the first line of the supply's notes.

## Behaviour

### On the phone, in the shop

1. The owner opens Shopping. Under 1024 px the page is a checklist grouped by where, one heading per shop, with the items that have no where last under "Where not set".
2. Each item is one full-width row at least 64 px tall: a large empty circle on the left, the name with its count (Cable ties ×5), and the reason and design in smaller text below.
3. One tap anywhere on the row marks it bought. The row leaves the list at once.
4. A dark bar at the bottom says "Bought Cable ties ×5" with a large Undo button. The bar stays six seconds. Undo puts the item back.
5. Nothing needs typing to buy. The quick add form sits folded at the bottom under "Add an item".
6. Below the checklist, "Bought recently" folds open to show what was bought or dropped in the last 14 days, each with Put back.

### On the desktop

1. A quick add row at the top: what, count, why, where and Add. Where suggests the wheres already used. Where stays filled after an add, because the next item is often for the same shop.
2. One table per where, with what (and a link icon when there is a link), count, why, for which design, added by and when. The columns for design and added by give way first when the table is narrow.
3. Choosing a row opens the detail panel beside the table: what, count, where, why, link, design, Save, an optional price, Mark bought and Drop. An item from a supply says "A supply on Tools", which opens that supply.
4. "Bought recently" sits under the tables, folded.

### For the assistants

- AddShoppingItem puts something on the list. Name and where are required, count defaults to one, and the reason, link and design are optional. The tool asks the assistant to reuse a where already on the list.
- ListShoppingList lists what is needed, grouped by where. Show recent lists what was bought or dropped in the last 14 days. Where narrows to the items whose where contains the text, ignoring capitals.
- UpdateShoppingItem changes the name, count, reason, where, link or design. State needed puts a bought or dropped item back.
- MarkBought records that the owner bought it. PriceYen records the expense, with the where as the vendor, the category supplies unless another is sent, and today in Japan unless a day is sent.
- DropShoppingItem takes it off the list without buying it.
- The same actions are on REST under /api/shopping for the web app.

### With Tools

1. The owner marks a supply Low or Out on Tools. Its name goes on the list with the reason Low or Out, where from its notes, and the owner as the adder. If an item of that name is already needed, that item is linked to the supply instead, and Low or Out goes first in its reason.
2. Changing between Low and Out changes the reason. The item keeps its count and its other reasons.
3. Marking the supply Have drops its needed item. A bought item stays bought.
4. Buying the item sets the supply to Have.
5. Tools shows "3 supplies on the shopping list" above its table, linking to Shopping. With none, the line is absent.

## Edge cases

| Situation | What happens |
|---|---|
| Two assistants add the same name at the same moment | The database allows one needed item per name. The second add finds the first one's item and adds to it |
| The same name is added after the first one was bought | A new needed item. The bought one stays in Bought recently |
| Two adders write the same shop differently, such as 100-yen shop and 100-Yen Shop | One group, because capitals and spaces around it are ignored. Daiso and 100-yen shop stay two groups |
| An item is renamed to a name already needed | Refused with ShoppingItemAlreadyNeeded |
| Put back while another item of that name is needed | Refused with ShoppingItemAlreadyNeeded |
| Bought tapped twice | The second changes nothing |
| Bought with a price on an item already bought | Refused with ShoppingItemSettled |
| Drop on a bought item | Refused with ShoppingItemSettled |
| Undo tapped before the Bought reached the server | Undo waits for the Bought, then puts the item back |
| The supply is renamed or its notes change while low | Nothing changes on the list. Only a change of level acts |
| The owner drops a supply's item while the supply stays Low | The supply stays Low. Marking it Out or Have later acts again |
| The supply is deleted | Its item stays on the list, no longer linked |
| The design is deleted | The item stays, with no design |
| The expense is deleted on Money | The item stays bought |
| An item is older than 14 days after it was bought | No longer listed. The row is kept |

## Errors

| Failure | Kind | Retry | Fix |
|---|---|---|---|
| No item has the id | ShoppingItemNotFound | after fix | Use an id from ListShoppingList |
| The name is already needed | ShoppingItemAlreadyNeeded | after fix | Change the item that is already needed, or drop one of the two |
| The item is already bought or dropped | ShoppingItemSettled | after fix | Put it back on the list with UpdateShoppingItem and state needed first |
| The design slug matches no design | DesignNotFound | after fix | Use a slug from the design list |
| A tap fails on the phone | The row comes back and the failure shows under the list | | |

## Alternatives

- **Keep the supply box on Tools beside the new list.** Two lists to read in the shop. The owner asked for one.
- **A list of shops, or a 100-yen shop flag.** The owner said the 100-yen shop should not be a domain feature. Free text grouped by its words does the job.
- **Ask for the price on every Bought.** The owner buys with one hand, and the receipt for a basket of 100-yen things is often recorded once on Money.
- **Delay sending Bought until the undo bar closes.** Leaving the page inside the six seconds would lose the tap. The tap is sent at once, and Undo sends a put back.

## Consequences

- Assistants write down what they notice, and the owner has one list in the shop.
- A supply's level and its item stay in step in one transaction.
- A price on Bought counts on Money, and putting the item back takes it off again.
- The wheres drift when adders spell a shop differently. The suggestions on the web app and the tool's description push toward reuse.

## Not in this feature

- Ordering from Amazon or any shop.
- Prices per item without a purchase, or a budget.
- Splitting one receipt across several items. Record it once with RecordExpense and mark each item bought without a price.

## How we know it works

- Adding Cable ties ×2 and then cable ties ×3 leaves one item of five with both reasons.
- Bought with a price of 330 yen records an expense of 330 yen at the item's where, and Put back deletes it.
- Bought twice changes nothing and records no expense.
- An item bought 15 days ago is not in Bought recently. One bought today is.
- A supply set to Low appears with the reason Low and the first line of its notes as where. Out changes the reason. Have drops it.
- Buying a supply's item sets the supply to Have, and putting it back restores Low or Out, whichever it was.
- The Tools line opens Shopping, and "A supply on Tools" opens the supply.
- At 400 px, one tap marks an item bought and Undo puts it back.

## Sources

- spooled: apps/api/src/application/use-case/add-shopping-item.ts, apps/api/src/application/use-case/follow-supply-level.ts, apps/api/src/application/use-case/mark-shopping-item-bought.ts, apps/api/src/presentation/mcp/shopping-tools.ts, apps/web/src/features/shopping, apps/web/src/features/workshop/components/supplies-on-list.tsx, docs/data-model-phase-2.md (part X)
