# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary:** high-school students in Mr. Comiskey's Sound Engineering and Advanced Music Production classes, working in class on school Chromebooks/laptops (about 1366×768). They pick songs they love and show where each instrument sits in the mix.
- **Secondary:** Mr. Comiskey, who creates assignments, collects Turn In codes through Google Classroom and reviews or grades the class.

## Product Purpose
3D Mix Lab teaches students to *hear* a mix by placing each instrument in a 3D "mix room": X = pan (left/right), Y = frequency (Low/Mid/High), Z = depth/volume (Front/Mid/Far). Success means students listen closely to real songs and can describe and diagram where every part sits, using real mixing vocabulary.

## Positioning
It is a listening and diagramming tool, not a DAW. The room's two-sided labels (Hz bands paired with listening words like "Warm vs. Muddy", "Punch vs. Boomy") turn an abstract plot into a vocabulary. It is built around one teacher's real assignment.

## Operating Context
- **My 3 Songs** is the core assignment and where the app began. Students load a song from YouTube or an audio file (both must stay supported), enter title and artist, and diagram it.
- **Diagram a Song** is the main extension: a teacher-chosen song with feedback and an attempt limit.
- **Challenges** (diagnostic mix fixes) and **Examples** (stems with solo/mute) are secondary and less developed.
- **Turn In** produces a code that students paste into Google Classroom. Teacher tools (import a code, batch roster grader) open from a Teacher Tools button.
- Work is saved in the browser (localStorage).

## Capabilities and Constraints
- React + Vite + Tailwind, deployed on Vercel. No accounts and no backend database.
- **Phones:** not a target. Show a friendly "open on a Chromebook or laptop" screen, with Turn In still reachable.
- **Planned:**
  - Assignment links that set what is assigned (which songs, Diagram a Song and its songs, which challenges). Students are graded only on what is assigned.
  - No letter grades shown to students, and a 50% floor on attempted parts.
  - Completion helpers that prompt deeper listening, e.g. a diagram with only 5 instruments, or a kick with no snare or hi-hat.
- The 3D nature of the room (front, bird's-eye and 3D views) must be kept.

## Brand Commitments
- The name is "3D Mix Lab".
- Voice: a teacher's plain, encouraging voice speaking to teenagers. No marketing language and no developer jargon.
- The current visual look is open to a full redesign, explored through many mockups first.

## Evidence on Hand
- Real songs, diagrams and challenge data live in `src/data/` (diagramSongs.json, challenges.ts, examples.ts, presets.ts).
- No testimonials or usage statistics. Don't invent any.

## Product Principles
1. Listening first: the interface should send students back to their ears, not to numbers.
2. My 3 Songs is home; everything else extends it.
3. Grade only what was assigned, and coach rather than punish.
4. The room's vocabulary (Warm vs. Muddy) is the lesson; protect its legibility.

## Accessibility & Inclusion
Used in a school setting, so aim for WCAG AA: keyboard operability, readable text sizes on Chromebook screens, and reduced-motion support.
