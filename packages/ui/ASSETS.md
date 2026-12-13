# Assets register

Every piece set, sound, font and icon set that ships in the app is listed here **before** it is used. Only MIT, BSD, Apache-2.0, ISC, OFL (fonts), CC0 or CC-BY (with credit shown on the About page) are allowed. GPL/AGPL and "free for personal use" assets need the owner's OK first (see root `CLAUDE.md`, rule 7).

| Asset | Used for | Source URL | Licence | Credit needed | Checked by / date |
|---|---|---|---|---|---|
| `react-chessboard` default pieces (bundled SVGs, `defaultPieces`) | Board + promotion picker (temporary) | https://github.com/Clariity/react-chessboard (v5.12.4) | Package: MIT. **Artwork origin not stated; VERIFY** (looks like the Cburnett set, which Wikimedia lists under several licences incl. BSD/GPL/GFDL) | Unknown until verified | W1 build, 2026-12-13: replace with a confirmed CC0/MIT set before launch |
| Lucide icons | UI icons | https://lucide.dev | ISC | No | 2026-12-13 |
| Inter, JetBrains Mono (via `next/font/google`) | UI and notation fonts | Google Fonts | OFL-1.1 | No | 2026-12-13 |

## Rules

- Do not reuse the piece PNGs or `.wav` sounds from the old demo (in `main` history): their origin and licence are unknown.
- Do not use Chess.com's piece sets, sounds, board themes or icons.
- Record the exact version or commit of the source, and keep its licence text in `packages/ui/licenses/`.
