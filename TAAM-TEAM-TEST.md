# Fixed-distance team pilot (development branch only)

Practice Mode → Team → Quick Preset **TAAM – Team 30/40/50m**. Select three distinct archers in shooting order, enter team name, and start. Each keeps their own distance in all five rounds. Target face 80cm; 5–1 matrix; 6 arrows per end, one end per archer per round, 120 seconds. Total arrows 90; maximum team score 450. The editable Individual Distance per Archer option is limited to three archers in this pilot. No elimination round.

The feature uses the existing local practice sessions, not a multi-phone competition database. Results include combined score, submitted End progress, individual arrow rows, WhatsApp text, PDF via system print and the existing History/Excel mechanism. Same-distance modes continue using their original paths. No release or backend activation.

## Test

Run from repository root: `node tests/fixed-archer-team.test.cjs`. This exercises the real core scoring engine and the extension using a minimal DOM stub (not a browser), with preset, sequencing, all 15 ends, persistence before finalization, ranking/total and mode switching assertions.

Before merge: test actual mobile browser/PWA on Android and iPhone; setup labels and steppers, 120s timer and whistle, interruption/resume and backup/restore, score edits, history, Excel, WhatsApp and print output, BM/EN, and regression of personal and multiple-distance modes. Verify result output in the intended competition format. Cloud competition ranking and Excel roster import are separate future phases.
