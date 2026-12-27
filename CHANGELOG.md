# Changelog

## 1.1.1

### Fixed

- Selecting a piece, displaying legal targets and cancelling a drag preserve analysis and arrows.
- Duplicate pieces and animation frames no longer invalidate a confirmed position immediately.
- Unreadable boards clear unsupported results after a bounded recovery period and resume automatically once recognized.
- A single redraw can recover two consecutive moves when exactly one legal sequence matches.
- Manual side selection is available once a usable board position has been read.

### Added

- Brave interaction regressions for both board layouts, including passive analysis-request counting.

## 1.1.0

- Connected Manifest V3 board detection to a Windows native messaging host and Stockfish 19.
- Added legal move tracking, local opening recognition, MultiPV analysis, a draggable panel and board-aligned arrows.
- Added persistent settings, engine recovery and per-user Windows setup.
