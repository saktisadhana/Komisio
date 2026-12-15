> **Status 2026-12-15:** the app does not follow this document. The reference is the violet style live at https://komisio-its.web.app, defined in `modern/style.css` and `frontend/src/styles.css`. The text below records the Figma direction "Nota & Stempel + Cap", which was not built.

# Komisio design: Nota & Stempel + Cap (v4)

## World

Indonesian carbon-copy receipt book plus a rubber stamp in purple ink. Every order is a nota with a red numbered order no.; every approval and verified payment leaves a stamp. The world gives only type, palette, density and one signature move. Layout and controls stay standard web app components.

Replaces v2 "Proses cetak" (rejected: too generic/SaaS, not playful, wrong flow). Figma: file `pemweb`, page FP, section "App UI v4 (Nota & Stempel + Cap)" (`632:320`). v3 (`626:247`) felt too AI/SaaS; v4 adds a hand-drawn layer, mascot, sticker colors and a display face on the same skeleton.

## Colors

| Token | Hex | Job |
|---|---|---|
| nota-pink | #F6C9D6 | Shell: sidebar (desktop), top bar (mobile), login panel |
| sheet | #FFFFFF | Content ground |
| ink | #22264F | Text, primary button |
| ink-2 / ink-3 | #4B5080 / #6B6F94 | Secondary / tertiary text |
| line | #E3E1EC | 1px hairlines, borders |
| carbon-yellow | #F7E27A, tint #FCF3C4 | **Only** the current user's pending action (turn rows, action box, current stage) |
| copy-blue tint | #EAF2FB | Secondary info panels, artist notes, placeholders |
| stamp-purple | #6A3FA8, tint #EFE8F8 | **Reserved** for completed approvals and verified payments |
| numbering-red | #D2342C | Order numbers only; also error text, tint #FBE7E5 |

Status chips always carry text; color only supports it. Waiting-on-someone statuses use a white chip with a yellow outline so they stay visible on yellow rows.

## Typography

Display: Bricolage Grotesque ExtraBold for page titles (38, -2% tracking), section titles and the wordmark. Handwritten: Shantell Sans SemiBold, red #D2342C, for short notes only. UI text: Onest (400/500/600/700), tabular numerals for money, right-aligned. Courier Prime Bold only for order numbers ("No. 0142"). Scale: 28 page title, 18 section, 16 panel title, 14 body, 13 helper, 12 label.

## Elevation & shape

No shadows. Panels and tables: 1.5px ink outline, radius 16. Buttons are pills (radius 999). Money panels sit on carbon-copy tints: pink #FDEAF0 (nota, buku kas), blue #EEF5FD (riwayat, brief, ketentuan). Stamps rotate a few degrees (-8 to 6) at 88% opacity.

## Layout

Desktop 1440: 232px pink sidebar, main padding 40, 24 gap, right column 360–380 for nota/money. Mobile 390: pink top bar, 16 padding, sticky action bar above a 3-tab bottom bar (Jelajah, Pesanan, Akun).

## Components

- **Button**: primary ink fill white text; secondary white with 1px ink; ghost text only; disabled #ECEBF2.
- **Stempel/bulat**: double circle, "ACC" + date. Inside a completed stage box only.
- **Stempel/kotak**: rect stamp, "DITERIMA" / "LUNAS". Payment rows only.
- **Pill / status chip**: 8 statuses (Diajukan, Menunggu DP, Dikerjakan, Menunggu Review, Menunggu Pelunasan, Selesai, Ditolak, Dibatalkan).
- **Table**: #F7F6FA header row, 1px row dividers, turn rows tinted yellow.
- **Field**: label above, 1px border, helper below; error = red border + red helper.
- **Stempel mini**: 4 small boxes (checked purple / dashed yellow current / empty) for list rows.

- **Sticker chips**: status chips with 1.25px ink outline and fills: Diajukan #CFE6FF, Menunggu * #FFE16B, Dikerjakan #BFF0D9, Selesai #DCCBFF, Ditolak #FFC2B5, Dibatalkan #E6E4EE.
- **Maskot/Cap**: rubber-stamp character (pink knob, yellow neck, white body, purple pad). Poses: halo (sidebar, idle), senang (your turn, success), cemas (errors, rejected), ngantuk (empty, slot full). One per screen region; never on tables or money rows.
- **Coretan**: yellow highlighter under page titles, ink arrow, yellow star, red hand-drawn circle (marks whose turn), yellow tape on artwork frames, handwritten note.

### Signature

**Kartu stempel**: four equal boxes Sketsa, Lineart, Pewarnaan, Final across the full content width under the order title. Done boxes hold a purple ACC stamp with date; the current box is yellow and says whose turn it is; future boxes say "belum mulai". Stamps appear nowhere else except payment rows.

## Screens

Desktop: 01 Masuk, 02 Profil artis, 03 Form pemesanan, 04 Pesanan saya, 05 Detail pesanan (pembeli), 06 Dashboard artis, 07 Pesanan (slot penuh), 08 Detail pesanan (artis, verifikasi pelunasan), 09 Paket & add-on, 10 States (kosong, 409, 403, ditolak, validasi, dibatalkan, memuat). Mobile buyer: M02 profil, M03 form, M04 pesanan saya, M05 detail.
