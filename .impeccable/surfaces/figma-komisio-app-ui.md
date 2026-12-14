---
version: 1
slug: "figma-komisio-app-ui"
primary_target: "figma/komisio-app-ui"
related_targets: []
---

Scope: Komisio app UI, all 10 screens (desktop 1440) plus buyer mobile (390) for profil artis, form pemesanan, pesanan saya, detail pesanan. Built first in Figma (file pemweb, page FP), then React. Mode: Operate.
Audience/job: buyer on phone checks stage, approves WIP, uploads payment proof; artist on laptop accepts orders, uploads WIP, verifies payments.

## Direction contract
THESIS: Every order is a nota and every approval leaves a real stamp. Refuses the category default of a neutral SaaS stepper with a violet primary button.
OWN-WORLD: Indonesian carbon-copy receipt book. Sidebar and shell fill in nota pink #F6C9D6; white sheet content; carbon-blue ink #22264F text; yellow carbon #F7E27A only for the buyer's or artist's current action; light-blue copy #BFD7F2 for secondary panels; purple stamp ink #6A3FA8 reserved for completed approvals and verified payments; red #D2342C numbering-machine order numbers. One grotesque (Onest), tabular money columns, 1px hairline grid #E3E1EC, radius 6/10, no hard shadows.
STORY: The visitor sees whose turn it is, what has been stamped as done, and what is still unpaid, then acts with one standard button.
FIRST VIEWPORT: Pink sidebar left; order title with red No. 0142; directly under it the kartu stempel, four equal boxes Sketsa to Final at full content width, done boxes stamped purple ACC with date, the current box dashed yellow saying whose turn; below, WIP image with Setujui and Minta revisi buttons; right column payment rows with DITERIMA/LUNAS stamps.
FORM: Nota & Stempel, position 3 of 7 on the grounded list (assigned by roll); raises: reserved active-path ink (orienteering), one face strict hairline grid (design annual), dense tabular numerals (datamatics), artwork as the only full-bleed color when browsing (streaming wall). seed:7a102df5a9d0aea7
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
