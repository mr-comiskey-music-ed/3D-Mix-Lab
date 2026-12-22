# 3D Mix Lab

Product and users: `PRODUCT.md`. Vite + React + TypeScript + Tailwind 4, deployed on Vercel.

## Workflow
- `npm run dev` (port 3000), `npx tsc --noEmit`, `npm run build`. Check UI changes in a browser at 1366×768.
- Work on a branch. Push or merge to `main` only when asked.

## Look
- Sticker style: jade `#127a52` (`--brand`) and sunflower `#ffd23f` (`--sun`), ink `#0f1533` outlines, white cards.
  Shared classes (`.ml-*`) and tokens live in `src/index.css`; use them, not one-off colors.
- Text on jade is white or sunflower, never ink. Selected tabs and pills are sunflower with ink text.
- Logo: `public/favicon.svg` (also the header logo); the PNG icons are rendered from it.

## Codes and links (`src/utils/serialization.ts`, `src/utils/assignment.ts`)
- Never break old codes: `VML2-<deflate base64url>.<checksum>`, and v1 codes still decode. Only add optional keys.
- Challenge, song and assignment ids are stored in codes and links: never rename or remove one.
- Compression is retired, but its slot in each packed sound stays (written as 0) so codes line up.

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
