# 3D Mix Lab

Product and users: `PRODUCT.md`. Vite + React + TypeScript + Tailwind 4, deployed on Vercel.

## Workflow
- `npm run dev` (port 3000), `npx tsc --noEmit`, `npm run build`. Check UI changes in a browser at 1366×768.
- Work on a branch. Push or merge to `main` only when asked.

## Look
- Sounds that aren't playing: half faded with readable names while the song is stopped, faded further during
  playback (`softDim` in `sticker.tsx`). Unassigned tabs and pills use `.ml-unassigned`, never a low-contrast fade.
- Sticker style: jade `#127a52` (`--brand`) and sunflower `#ffd23f` (`--sun`), ink `#0f1533` outlines, white cards.
  Shared classes (`.ml-*`) and tokens live in `src/index.css`; use them, not one-off colors.
- Text on jade is white or sunflower, never ink. Selected tabs and pills are sunflower with ink text.
- Logo: `public/favicon.svg` (also the header logo); the PNG icons are rendered from it.

## Codes and links (`src/utils/serialization.ts`, `src/utils/assignment.ts`)
- Never break old codes: `VML2-<deflate base64url>.<checksum>`, and v1 codes still decode. Only add optional keys.
- Challenge, song and assignment ids are stored in codes and links: never rename or remove one.
- Compression is retired, but its slot in each packed sound stays (written as 0) so codes line up.

## Challenges (`src/data/challenges.ts`, starting mixes in `challengeDiagrams.json`)
- Bar shows `shortTitle`; the open challenge shows the full `title`. Descriptions hint at the problem, never the fix.
- Sound names match the instrument panel (e.g. "Lead Vocal", never "Vox").
- Grading is a continuum, never one right answer: each check returns 0–1 for how much of the problem is gone
  (`solvedBy`, `ramp`); main checks are averaged, `guard` checks (e.g. "No yellow arrow badges") multiply,
  but take off at most half (factor 0.5–1), so a mix whose problems read "Solved" never shows 0%.
- Two rounds: one "Check my mix" (score + tips in the sidebar), then "Final submission" (confirm) locks the score
  and the stage. Diagram a Song uses the same words ("Check my diagram", "Final submission").
  Changes after the check count at 75% (`KEEP_WORKING_SHARE`, same as Diagram a Song), and students are told so
  (`KEEP_WORKING_LINE`). Check my mix stays off until two sounds have changed; there's no "Keep working" step.
- Explanation box: the challenge's `explainPrompt`, else "Explain one of your fixes."

## Grading (`gradeAgainst` in `assignment.ts`)
- No letter grades. Unstarted parts score 0; attempted parts get at least 50%.
- Diagram a Song: a sound still on its starting spot scores 0 (`matchPlaced` in `songMatch.ts`), so an untouched
  layout earns nothing.
- Challenges scale onto that floor (50 + half the score); with explanations required, the fix is 80% and the
  explanation 20%. A challenge step is done once submitted.

## Turn In and teacher tools (same pattern across all the labs)
- Turn In: "Turn in your work", the assignment's parts, Your Name ("First name and last initial"), Get my code.
- Teacher tools (closed by default), in order: Class roster, Make an assignment link, Bring in a code (loads a
  code's songs into My 3 Songs; imported songs are marked and flagged).
- Roster flags ⚑ (teacher only, CSV "Flags"): the same code pasted twice; edited or damaged codes (read only by the
  roster, with `decodeV2(code, true)`; every other decode stays strict); several codes with one name; imported
  songs; songs nearly identical to another student's (`similarity.ts`).
- With an assignment link, assigned tabs show step numbers (✓ when done, n/m progress), unassigned tabs fade, Turn In
  is the last step, and the header's "Next" pill goes to the next unfinished assigned tab (it pulses once the
  current one is done). Challenges and Diagram a Song open on their first assigned item and fade the rest.
- Opening an assignment link shows a one-time welcome card (`AssignmentWelcome.tsx`): the title, the assigned steps in
  tab order, Turn In last, and "Start with …". Without a link, the Challenges tab shows challenges submitted (n/5).
