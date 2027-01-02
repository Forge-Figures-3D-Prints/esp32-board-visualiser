# Saved Setups Implementation Plan

**Goal:** Keep named setups in the browser and as files.
**Architecture:** `src/saved.js` holds the list, names and file format with no page code, so Node can test it. `src/view-saved.js` is the window. `src/state.js` shares how a setup is packed and read.
**Spec:** `docs/superpowers/specs/2027-01-02-saved-setups-design.md`

## Global constraints
- No dependencies, and no CSP change. Storage is optional: every access can throw.
- The storage key must not start with `ff-visualiser-`, which `src/theme.js` reads as a board's setup.
- Names and files come from people: escape names, and pass every setup through `restore()`.

## Review focus
Each has a test in Task 1: full or blocked storage; a damaged list; a hostile or wrong file; the same name in different case; opening the same file twice.

### Task 1: the list and the file format
Files: `src/saved.js`, `src/state.js`, `test/saved.test.js`
- [x] Failing tests, then `all()`, `add()`, `replace()`, `rename()`, `remove()`, `putBack()`, `taken()`, `unique()`, `suggest()`, `isSaved()`, `toFile()`, `fromFile()`. Writers return false when storage refuses.

### Task 2: the window
Files: `index.html`, `style.css`, `src/view-saved.js`, `src/app.js`
- [x] Menu item, window, save, open (with the offer to save first), rename, delete, download, open a file.
- [x] Check in a browser: both views, both themes, 320px, blocked storage.

### Task 3: docs
- [x] `README.md` and `docs/guide.md`, full test run.
- [x] Commit, push, check the live page.
