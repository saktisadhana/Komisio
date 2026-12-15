# Product

<!-- impeccable:product-schema 1 -->

> Komisio. Sources: Brief_Komisio, Pembagian_Tugas_Proyek_Komisio.docx, and the team's interview answers (2026-12-10).

## Platform

web

## Stack
React + React Router + Tailwind CSS (frontend), Express.js + Prisma + PostgreSQL (backend), JWT auth. Runs on localhost for the week-16 demo. Final project for Pemrograman Web, ITS IT department, group 10.

## Users
- **Artist (artis):** an illustrator who takes drawing commissions. Uses a laptop at the drawing desk to manage slots, packages and add-ons; accept or reject orders; upload WIP; and verify DP and pelunasan (the remaining balance).
- **Buyer (pembeli):** someone ordering a drawing. Checks progress mostly **on a phone**: pays the DP, reviews WIP, asks for revisions, pays the balance, and downloads the final file.

## Product Purpose
Manage drawing commissions from order to final file, all in one place. Each order moves through stages Sketsa → Lineart → Pewarnaan → Final, and the buyer has to approve each stage before the artist can move on.

Success means:
- Buyers see the stage, their queue position and an estimated finish date without having to ask.
- Artists never accept more orders than their slots allow, and revisions stay within what the package includes.
- Payment proof, WIP files and revision notes no longer get scattered across chat.

## Positioning
Komisio claims all three of these at once:
1. **Fair rules for both sides, enforced by the server.** The artist can't move to the next stage until the buyer approves it. Revisions are capped per package. The full-resolution file stays locked until the order is paid in full.
2. **No more "udah sampai mana kak?" (how far along is it?).** Live progress, queue position and an estimated finish date, so buyers never have to chase the artist.
3. **Made by artists, for artists, built for how Indonesian artists actually work.** A DP up front and pelunasan at the end, paid by bank transfer and verified by hand, priced in Rupiah. Copy is in Indonesian.

## Operating Context
- 8 statuses: Diajukan, Menunggu DP, Dikerjakan, Menunggu Review, Menunggu Pelunasan, Selesai, Ditolak, Dibatalkan. An order has a status and a stage as separate fields.
- There are two branching decisions: the artist accepts or rejects the order, and the buyer approves the WIP or asks for a revision.
- Deadlines:
  - **DP deadline:** once it passes, the artist may cancel the order.
  - **Review deadline:** once it passes, the artist may auto-approve. Both are checked when the button is clicked, so no order changes status on its own. A scheduled job only sends reminders before each deadline.
  - **Target days per stage:** orders past it show as "Terlambat" (late) while the artist is working. Orders waiting for the buyer's review don't count, and that waiting time is not charged to the artist when the buyer asks for a revision.
- Estimated finish = queue position × average stage duration. When there's no history yet, it falls back to the package's target days.
- The dashboard refreshes by polling. Its totals are calculated in the database using the same filters as the list page.

## Capabilities and Constraints
- Database: 18 tables (User, ProfilArtis, MetodeBayar, Paket, AddOn, Order, OrderAddOn, ProgressUpdate, Pembayaran, Kategori, LogAktivitas, Notifikasi, LanggananPush, Pesan, Ulasan, Laporan, Pengembalian, LogAdmin). Money columns use Decimal. The price is copied onto the order when it's created.
- Three transactions:
  - **T1, accept:** an UPDATE that only succeeds while a slot is free.
  - **T2, approve WIP:** returns 409 if the same approval is sent twice.
  - **T3, verify pelunasan:** releases the artist's slot.
  - Cancelling also runs as a transaction.
- The full file download returns 403 until the order is Selesai and belongs to the buyer. A transfer reference number can only be used once.
- Every page shows loading, empty and error states, plus the API's validation messages.
- Payments: QRIS and virtual account through Midtrans are verified automatically; direct transfer to the artist is checked by the artist. Gateway money stops in the platform's Midtrans account.
- Listings carry artist-written questions, including image references. The answers are copied onto the order.
- Artist profiles may include the artist's own images, HTML, CSS and JavaScript, always inside a sandboxed iframe.
- One Firebase account covers the marketplace and the cloud studio. Email must be verified. Admins are created from the command line, never by sign-up.
- Buyer and artist talk inside the order. After completion the buyer can leave one editable review, shown with their first name.
- Admins answer reports, close accounts, take down listings, hide reviews, cancel orders and record refunds. Every action needs a reason and is logged. Recording a refund does not move money.
- Notifications show in the app and, if switched on, on the device. There are no email notifications.
- Out of scope: automatic payout to artists, automatic refunds, and more than one artist per order.

## Brand Commitments
- Name: **Komisio**. Tagline: an interactive, creative commission site, made by artists for artists ("akhirnya ada site yang bagus untuk kita para artis").
- Voice: professional but playful. Calm and exact around money and files; warm in small moments. Indonesian, sentence case.
- Rejected directions: a dark, gamer-style marketplace (VGen/Artistree), and the neobrutalist moodboard v1.

## Evidence on Hand
- **Seed data only:** 2 artists, 3 buyers, packages, add-ons, and orders in various statuses. There are no real users, testimonials, reviews, statistics or press. Never make them up.
- **The team's own artwork** (team members and friends) may be used for portfolio and WIP images. Until it's supplied, use clearly marked placeholders.
- **No real payments:** transfer proof is uploaded and verified by hand, and no money actually moves. Don't show bank logos or claim the payments are real.

## Product Principles
1. **The server is the referee.** Every rule (slots, revision quota, stage order, file lock) is enforced in the backend. The UI explains the rule; it doesn't replace it.
2. **Show whose turn it is.** Each state answers "what's next, and who does it?" before anything else.
3. **The artist's work is the hero.** The interface stays quiet so the drawings stand out.
4. **Money and files are serious.** Amounts, reference numbers and downloads are always clear and never playful. The playfulness belongs to small moments.
5. **Buyers on the phone, artists at the desk.** Buyer flows must work comfortably on mobile; artist flows can be denser on desktop.

## Accessibility & Inclusion
Target WCAG 2.1 AA: text contrast at least 4.5:1, visible keyboard focus, and labels on every form field. Status must never be shown by color alone; always add text.
