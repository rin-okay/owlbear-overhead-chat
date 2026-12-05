# Overhead Chat v4.5 audit

Compared Overhead Chat 4.4.23 with 4.5.0. The largest measured improvements were in opening the hotbar, combining definitions from many tokens, and exporting token-owned actions. Measurements used generated characters and mocked Owlbear clients. They do not measure frame rate or network latency in a live room.

## Performance and loading

| Entry point | Eager local JS modules, before → after | Source bytes, before → after |
| --- | ---: | ---: |
| Hotbar / quickbar | 43 → 33 | 306,654 → 206,584 |
| Chat | 62 → 61 | 519,390 → 505,069 |
| Background | 74 → 74 | 589,035 → 579,901 |
| GM Assignment | 69 → 69 | 618,560 → 606,740 |

The counts follow static imports and re-exports from each entry point, counting each resolved URL once per window. They exclude HTML, CSS, remote dependencies, and dynamic imports. Browser caching and transfer compression affect actual downloads. The hotbar now loads the backup and handoff validation modules on demand when a player needs the fallback package. Opening it with a GM present requires about 33% less eager local JavaScript.

- **Combat settings.** Changes to chat history and unrelated browser preferences used to refresh GM combat settings. A co-GM refresh requested the entire catalog and character list to display two values. The panel now reads those two values on opening, filters subsequent events, and skips the read while hidden.
- **Player hosting.** Routine party updates used to trigger another package build with two authority checks and compression. The host now rebuilds on relevant hosting, catalog, or Motif changes. Synchronous notifications share one scheduled check. Failed background refreshes back off from 10 seconds up to five minutes. Authority is rechecked before publishing.
- **Player profiles.** Host discovery reuses the room snapshot already maintained by the background. An empty queue of profile edits skips the authority lookup. Messages that change profiles still verify authority.
- **Movement and stats.** Token position updates used to rerender all six save adjustments after the stats form had loaded. The form now compares the token, permission, stats and active effects before updating its controls. An unchanged form keeps in-progress edits.
- **Large encounters.** Combining many token catalogs used to copy the growing catalog once per token. It now copies the shared catalog once and inserts the token definitions. The same change applies when combining custom conditions. In a fixture with 100 tokens and 10 distinct actions each, the combat catalog merge took **4.56 ms before and 0.18 ms after**. Each figure is the median of 25 runs after three warmups. Both produced 1,000 definitions.

## Storage and recovery

| Data | Finding and behavior in 4.5 |
| --- | --- |
| Token exports and character library snapshots | A granted token-owned definition used to appear in both the export catalog and the token setup. It is now stored once under the token setup. A ten-action fixture fell from **5,919 to 3,519 UTF-8 JSON bytes**, about 41%. The restore check recovered all ten definitions. Savings depend on how many token-owned definitions a character has. |
| GM chat | Keeps 20 eligible completed entries per GM and room. A normal chat save now considers at most 21 candidates instead of scanning up to 1,000 live entries. Clear and recovery rebuild the saved list. Incoming recovery now enforces the 1,000-entry limit across the entire reply and ignores duplicate chunks. |
| Combat log | Keeps 100 entries live and 20 in browser history. Repeated writes of identical saved history are suppressed. Damage application receipts on each token are capped at 200. |
| Custom skill cache | The persistent cache permits up to 250 entries and 256 KiB. A large definition that does not fit now yields its place to smaller entries. The selected loadout can still use a definition in memory. |
| Cloud backup | The active host checks configured sections on startup and every 20 minutes. An unchanged successful check can skip the Worker. Unchanged remote revisions now also skip local baseline writes. Existing loss review, conditional uploads and Worker quota checks remain in force. |
| Private handoff copies | The host, recovery and combat copies serve different restore operations. Large copies use gzip when it reduces the stored representation. Actual usage depends on the campaign and how many rooms this browser has visited. |

## Unused code and legacy support

Checked all 125 top-level JavaScript modules for references, inspected imports and their uses, and checked callers across the companion folders before removal. Removed obsolete hotbar slider readers and writers, melee timing settings, unused projectile and damage helpers, an old effect-slot builder, and five unused assignment imports.

Removed the temporary **Migrate definitions to token** button and its conversion routines. New Chronicle! and Forge! imports still write directly to the selected token. Removed global-to-room appearance copying, letter-to-physical-key conversion, old Bless animation recovery, special handling for obsolete placement replies, and implicit rewrites of older Prone and Sneak Attack definitions. Current condition rules use the saved definition. Custom attacks use damage rows and an explicit to-hit formula.

| Restore input | Accepted in 4.5 |
| --- | --- |
| Campaign backup | Stage 1 campaign envelope, format v1, with current section data |
| Individual token file | Overhead Chat token format v2 with token setup |
| Player roster file | Room-scoped roster format v2 |
| Old standalone F8 catalog, token v1, room-less roster v1 | Rejected |

**Upgrade impact.** A definition that exists only in the retired dice/modifier format must be recreated before it can be used or restored. Browser-only shortcuts, slider offsets, and unconverted imports no longer migrate. An unsupported saved roster blocks automatic roster writes. Installing 4.5 does not purge stored keys, edit live tokens, or rewrite existing backup files.

## Verification and remaining limits

The automated suite exercises grants, combat, profile and token restore, host departure and return, cloud conflict review, interrupted uploads, history clearing, and roll queue timeouts. The enabled-handoff regression sends 100 party-only notifications and a burst of ten skill notifications. It verifies zero additional room metadata reads for the party updates and one publication for the catalog edit. The full suite runs with `node --test tests/*.test.mjs`.

The largest eager entry points remain GM Assignment and the background. The audited hotbar improvement is a source-size result. Live Owlbear load time, browser disk usage in a real campaign, and production Worker traffic were outside these measurements. Per-room retention limits do not impose a global disk limit across campaigns. A failed handoff publication leaves the last published package available, so an oversized package can still require GM intervention.
