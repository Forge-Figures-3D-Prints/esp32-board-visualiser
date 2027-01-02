# Saved setups

Agreed with Shay on 2027-01-02: a named list in the browser, plus files.

**Why.** The page keeps one setup per board, and starting another replaces it. People with more than one project need to keep each of them and come back to it.

## Approaches
- **A named list in this browser.** No account and no server, but clearing browser data deletes it.
- **The list plus files** (chosen: “do A and B together”). A setup can also be downloaded and opened again, as a backup or on another device.
- **Accounts.** Syncs by itself, but needs sign-in, a database and looking after people's data. Not done: the page promises no account.

## What it does
- “Saved setups” is the first item in the Share menu, now called “Save & share”. It opens a window, the same in Guided and Full.
- Saving suggests a name: the project's, or else the parts'. A setup opened from the list suggests its own name. A name that's taken asks before replacing.
- Opening goes to the setup's board and brings back pins, names, links and levels. Undo takes it back. It replaces the setup kept for that board, so if that one isn't saved the window offers to save it first.
- A saved setup only changes when someone saves over it.
- Rename, and delete with Undo, happen in the list.
- Download writes one setup as a `.json` file. “Open a file” adds it to the list and opens it. A file that isn't a setup, or is for an unknown board, says so and changes nothing.
- If the browser won't store it, the window says it wasn't saved and offers the link and the file.

## Not included
Accounts, syncing, folders, saving automatically into a named setup, wiring ticks and simulated sensor readings.
