# Third-party components

- **Stockfish 19** · [official release](https://github.com/official-stockfish/Stockfish/releases/tag/sf_19). The complete, unmodified Windows x86-64 universal ZIP is included. It contains the engine, AUTHORS, Copying.txt (GPLv3), src, scripts, build instructions and upstream notices. [Corresponding upstream source](https://github.com/official-stockfish/Stockfish/tree/sf_19). The host runs Stockfish as a separate UCI process. The archive SHA-256 is `3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7`. The extracted executable SHA-256 is `45bc8e4969147db9c2eb533810637994619bff0eacc81ccfd9854394901bcbd0`.
- **chess.js 1.4.0** · [upstream](https://github.com/jhlywa/chess.js). The local chesslogic/chess.js contains the npm ES build in a closure exporting the Chess constructor to the isolated extension world. The source map reference and ES export line were removed. The BSD-2-Clause license is in chesslogic/chess.LICENSE.txt.
- **Opening names** · [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074). All 3,865 lines in a.tsv through e.tsv were replayed with chess.js. The first four fields of the normalized FEN index the ECO and name. The CC0 dedication is in chesslogic/openings.CC0.txt.
- **Tests only** · Playwright Core 1.56.1 and @lichess-org/chessground 10.5.0 were used locally. Neither package is bundled with the extension.

## Stockfish source and build materials

The unmodified archive **stockfish-windows-x86-64-universal.zip** beside the installer includes the executable and corresponding Stockfish 19 sources. Extract a separate copy for development. See stockfish/src, stockfish/scripts, stockfish/README.md, stockfish/AUTHORS, stockfish/Copying.txt and stockfish/wiki/Compiling-from-source.md. The GPL text is also supplied as [Stockfish-COPYING.txt](Stockfish-COPYING.txt). Retain the complete upstream archive when redistributing the Windows package.

The precise NNUE evaluation network is embedded in the binary. In the extracted stockfish folder, run the following in PowerShell to recover the build input offline.

```powershell
@('export_net nn-1a298aa575a0.nnue','quit') | & .\stockfish-windows-x86-64-universal.exe
Copy-Item .\nn-1a298aa575a0.nnue .\src\
```

Network SHA-256 is `1a298aa575a085434d29027978dc36867fe9c5bcea9376654b7a8eba1e52dfc2`. The [upstream network](https://github.com/official-stockfish/networks/blob/master/nn-1a298aa575a0.nnue) and the bundled scripts/net.sh provide alternative access. Upstream copyright and attribution details, including the data credits in the Stockfish README, remain intact.

The project MIT licence applies only to original extension, host and project materials. The included third-party components retain their own terms.
