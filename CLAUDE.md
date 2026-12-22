# 3D Mix Lab

See `PRODUCT.md` for the product. Vite + React + TypeScript + Tailwind, Vercel. `npm run dev`, `npm run build`,
`npx tsc --noEmit`. Work on a branch; don't push or merge to main unless he says so.

## Codes (`src/utils/serialization.ts`), never break old ones
- `VML2-<deflate base64url>.<checksum>`; v1 codes still decode. Only add new optional keys; challenge, song and
  assignment ids are saved in codes and links: never rename or remove one.

## Turn In and Teacher tools (Dec 2026, same pattern across all the labs)
- Turn In tab: "Turn in your work", the assignment's parts, Your Name (placeholder "First name and last initial"),
  Get my code. Teacher tools (closed) in this order: Class roster (grade a class), Make an assignment link, Bring in a
  code (loads a code's songs into My 3 Songs; imported songs are marked and flagged on the roster).
- Flags ⚑ on the roster (teacher only, CSV "Flags"): same exact code pasted more than once, edited/damaged codes
  (shown and flagged, read with `decodeV2(code, true)` only by the roster; every other decode stays strict), more than
  one code with one name, imported songs, songs nearly identical to another student's (`similarity.ts`).
- Assignment steps live in the tabs: with a link, assigned tabs get a step number (✓ when done, n/m progress),
  unassigned tabs are faded, Turn In is the last step, and the header's "Next: …" pill goes to the next unfinished
  assigned tab after the current one, else Turn In (pulses once the current one is done). Challenges and Diagram a
  Song open on their first assigned item and fade the rest.
