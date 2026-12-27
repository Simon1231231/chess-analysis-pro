# Chess Analysis Pro

**Windows x64 · Manifest V3 · Stockfish 19**

Study standard chess positions directly on Chess.com and Lichess analysis boards. A local Windows process runs Stockfish. The extension draws candidate moves on the board and shows evaluation, principal variations, opening names and search depth in a draggable panel.

> **Fair play**  
> Use only where engine assistance is permitted, such as private study or post-game review. The detector can activate on other pages of the supported sites. Pause analysis before opening a game or puzzle where help is prohibited. Closing the panel leaves analysis running.

## Install

You need Windows 11 x64, Brave, Edge or Chrome with unpacked extensions enabled, and Windows PowerShell with the .NET Framework 4.x x64 compiler. The release includes the engine. No administrator access, Node.js or Python is required for normal use.

1. From **Releases**, download `Chess-Analysis-Pro-1.1.1-Windows-x64.zip` and `SHA256SUMS.txt`. Compare the output of the following command with the Windows ZIP entry before extracting.

   ```powershell
   Get-FileHash .\Chess-Analysis-Pro-1.1.1-Windows-x64.zip -Algorithm SHA256
   ```

2. Extract the entire ZIP into a permanent writable folder. Keep `stockfish-windows-x86-64-universal.zip` inside it unopened.
3. Run **install.bat** as the Windows user who runs your browser. The installer verifies the engine, compiles the native host and registers its location for your account.
4. Open `brave://extensions`, `edge://extensions` or `chrome://extensions`. Turn on **Developer mode**, select **Load unpacked** and choose the `chess-analysis-extension` folder containing `manifest.json`.
5. Refresh any open analysis tabs. Open [Chess.com Analysis](https://www.chess.com/analysis) or [Lichess Analysis](https://lichess.org/analysis). From the standard start, play **1. f3 e5 2. g4**. Look for **Qh4#** and an arrow from d8 to h4.

**Upgrading** Close analysis tabs and uninstall the previous copy before switching directories. If you updated the same directory from 1.1.0, reload the extension in your browser and refresh the tabs. The native host is unchanged in 1.1.1.

## Configure analysis

Open the extension popup, select a preset or adjust the sliders, then click **Save & Close**. Pause and Resume take effect immediately.

| Setting | Effect |
|---|---|
| Balanced | Depth 15, 10 threads, 512 MiB hash, one line |
| Max | Continuous search, 10 threads, 512 MiB hash, unrestricted strength and opening recognition |
| Depth | 1–40 for bounded searches. Zero runs continuously until stopped or the position changes. |
| Candidate lines | 1–5 variations. More lines generally reduce depth at a given search time. |
| Moves per line | 1–12 plies. Each ply is one player's move. |
| Display | Toggle arrows, best move emphasis, evaluation bar, progress, opening names and panel visibility. |

Positive scores favor White. **+0.25** means 25 centipawns. **−M1** means Black has mate in one. The bar shows White's estimated score from Stockfish's win/draw/loss model, counting draws as half. Drag the panel by its title. Restore a hidden panel with **Show analysis panel**.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Native host missing or forbidden | Run the installer from the current folder using the browser's Windows account. Check the extension ID `kkpbnjoeogfijjaoeaalbcflhclcgdgm` and browser policies. Refresh the tab. |
| Another copy is registered | Run the previous folder's uninstaller first. If you moved it, restore that folder to its original location. |
| Checksum or build failure | Re-extract the full download. Verify the inner ZIP is intact and the .NET Framework compiler is installed. Security policies may block unsigned local executables. |
| No panel | Resume analysis, enable the panel, check site access and refresh. Use a visible main board at least 200 CSS pixels wide. |
| History unavailable | Enter the site's complete position under **Position (FEN)**. Without history, a side selection alone cannot recover castling, en passant or counters. |
| High CPU use | Choose Quick, reduce threads or pause. Each visible analysis window can run its own engine. |

## Privacy and limitations

Position analysis and the 3,865-entry opening index run locally. Settings are stored in browser extension storage. Content scripts run on chess.com, www.chess.com and lichess.org over HTTPS. The extension uses native messaging and storage permissions.

Standard chess only. The detector uses the largest eligible board and depends on site markup. Embedded boards, variants, incomplete move histories and site redesigns can affect recognition. Brave regression tests used local Chessground and representative Chess.com layouts with real Stockfish. Live-site coverage remains unverified because both public analysis pages returned browser challenges during testing.

## Uninstall

Close analysis tabs, remove Chess Analysis Pro from your browser and run **uninstall.bat** in the installation folder. It removes this copy's current-user host registrations and generated runtime. You can then delete the extracted folder.

## Development

From a repository checkout, use Node.js 24 to run `node chess-analysis-extension/tests/check.cjs`. Build without changing the registry using `powershell.exe -NoProfile -File .\setup.ps1 -BuildOnly` and run `python chess-analysis-extension/tests/native.py` with Python 3. For browser tests, install the host normally and use a dedicated test installation.

```powershell
npm.cmd install --no-save --ignore-scripts playwright-core@1.56.1 @lichess-org/chessground@10.5.0
node chess-analysis-extension/tests/interactions.cjs
node chess-analysis-extension/tests/browser.cjs
```

The interaction suite defaults to Brave. The broader suite defaults to Edge. Set `BROWSER` to the browser executable to override either. Tests use temporary profiles and local pages.

## Licences

Original project code is available under the [MIT licence](LICENSE). Stockfish runs as a separate UCI process under the [GNU GPL v3](Stockfish-COPYING.txt). Its matching source, build scripts and authorship records are in the included Stockfish ZIP. See [third-party notices and network recovery instructions](THIRD_PARTY.md) for Stockfish, chess.js and the Lichess opening data. This independent project is unaffiliated with the supported sites.
