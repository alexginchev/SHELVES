---
version: alpha
name: Shelves
description: "A reading community whose home opens on a three-dimensional shelf of recommended books."
colors:
  canvas: "#111416"
  surface: "#1D2224"
  foreground: "#F6F3ED"
  muted: "#B9C1BF"
  rule: "#343B3C"
  focus: "#F1A786"
  brandAccent: "#F1A077"
typography:
  display:
    fontFamily: "Cabinet Grotesk, Arial, sans-serif"
    fontWeight: 800
  body:
    fontFamily: "Cabinet Grotesk, Arial, sans-serif"
    fontWeight: 400
rounded:
  sm: "0.375rem"
  md: "0.75rem"
spacing:
  page-max: "1380px"
  section-gap: "1.5rem"
  page-gutter: "clamp(18px, 3.4vw, 52px)"
  card-padding: "clamp(20px, 2.4vw, 32px)"
---

# Shelves Design System

## Overview

The books are the most colorful objects on the page. At Home, upright jackets and a visible spine sit on a thin ledge. The selected title appears in oversized, low-contrast type behind them and in full with the author and synopsis below. Cabinet Grotesk and the monochrome surfaces carry this editorial treatment into the working views. The original animated Shelves mark retains its distinct color and lettering.

Shelves serves readers who track their reading, discover books, and share notes. The app uses English, browser-local dates and numbers, and a compact mobile layout. The desktop header keeps the main sections and quick shelves within reach. The mobile bottom bar keeps the primary destinations above the safe area.

## Colors

Dark mode uses charcoal, slightly raised surfaces, neutral rules, and warm foreground text. Light mode uses white, warm-gray surfaces, and dark foreground text. Both use the same interaction and navigation structure. The header theme button works across views and stores the reader’s choice. The shelf’s theme follows it.

Keep accent colors for focus, status and book jackets. Use the ordinary foreground and muted tones for readable text. Decorative titles can be low contrast because the same title is available in the description and controls.

Every reusable content surface must set its background and foreground together with theme tokens, including linked text. Do not introduce a fixed light or dark background inside a theme-aware component. Browser regression checks the rendered text-to-surface contrast in both themes at a minimum of 4.5:1; add new shared chips and panels to that check when they carry text.

## Typography

Cabinet Grotesk Medium carries interface text and descriptions. Extrabold carries headings and the title behind the shelf. Wrap long titles and author names in the readable layer. The oversized decorative title can extend beyond the visible scene.

## Layout

The shelf occupies the width of the Home stage, with recommendations and actions centered under its description. The rest of the Home feed follows below. On phones the shelf scales with the available width, the synopsis sits in normal flow, and the frame grows to contain it. Search occupies a separate row from the logo and appearance controls. Secondary destinations sit in a compact disclosure below the page heading. Keep a 44px minimum target for the main controls. Use the shared page gutter and card padding for every route; collection pages keep a consistent 24–28px section rhythm. The optional right rail disappears below 1200px so primary content has room to breathe.

## Components

- **Brand** uses the original animated SVG in a burnt-orange palette. The wordmark uses a lighter orange on dark surfaces. Its book-stacking reveal starts on every full page load; in-app navigation keeps the mark settled. Reduced motion displays the final mark immediately.
- **Authentication** uses a two-column layout with a greeting beside the form. On phones the greeting sits above the fields. The name or username updates as the reader types and uses the brand accent. The greeting uses the supplied Typeforward TF Mix variable font, served locally from `public/fonts/tf-mix-variable.woff2`, with a three-second breathing weight cycle. An invisible maximum-weight copy reserves the line geometry; reduced motion keeps the greeting still. The animated font is confined to the greeting.
- **Successful authentication** briefly welcomes the confirmed reader by display name with three books stacking in the warm accent, sage and foreground colors. Continue reading skips it immediately; otherwise it closes after 2.8 seconds. Reduced motion shows a static greeting for 0.9 seconds. The current route and any underlying book dialog are preserved. Feed filter groups use theme surfaces and contrasting text for both selected and unselected labels.
- **Home recommendations** use the server-ranked snapshot shared with Discover. The first pick previews by default. Hover or focus previews another pick. Click, tap, or keyboard activation opens that book’s detail page. The selected preview stays active as the reader moves to View book. Fewer available recommendations result in fewer visible books.
- **Home feed discovery** follows real public conversations with a small group of ranked books, a horizontally scrolling Google Books row, and reader links on narrow screens. Book jackets supply the color and the controls stay within the feed width. Empty post feeds still offer useful books without inventing social activity.
- **Monthly genre editions** live in the Home sidebar immediately below Readers to know. A compact publication masthead, oversized Cabinet heading and warm accent punctuation introduce a single-column genre list. Exactly one three-jacket preview sits inside the active genre link: the first available edition at rest, the hovered genre for mouse/pen, or the focused genre for keyboard navigation. The same link stays mounted as the preview changes, and leaving the genre list restores the default unless keyboard focus remains within it. Touch opens an edition with one tap. Existing paper/ink tokens govern both themes. The full article opens in the main column through a bookmarkable Home URL, with dated research sources and 20 or 30 books in a readable jacket-and-text list. Cover and BookCard own book rendering. Empty genres say their first edition is coming soon, without invented books or popularity counts. Archived editions retain their month. Below 1200px, the sidebar follows the feed and retains Readers to know above the edit; the duplicated feed reader strip is hidden. Readers to know and Reading Edit each retain the full sidebar width at every breakpoint; genre rows stay in one column, with image/text preview content sharing a row where space permits. Preview titles reserve three lines to prevent hover-induced layout churn. No full-size edition index occupies the conversation column.
- **Book details** give the real jacket a large place on a shallow reading stage. Title, author, public rating and the primary library action sit beside it; description and factual edition information occupy a calmer lower split. On phones these become one readable column. Book jackets supply the strongest color rather than a page-wide decorative image.
- **My Shelves** groups saved books on horizontal ledges by reading status. Covers remain the main visual; titles, authors, progress, and illustrated star ratings sit below each jacket. Each row scrolls on narrow screens, and a single book gets a short ledge instead of an empty full-width card. Search, sorting, custom shelves, and status views remain available.
- **Book collections** use compact numbered book rows with inset jackets, aligned titles/authors and a quiet metadata toolbar. A single-book list uses a short horizontal card rather than an oversized, unpadded gallery tile; empty descriptions reserve no space. The editor uses dense cover/title rows and six-dot grab handles, replacing separate up/down buttons. Mouse and touch pull a row into position with a visible gap and lifted state; keyboard users pick up with Space, move with arrows/Home/End, drop with Enter, or cancel with Escape. `src/book-lists.css` reuses existing surface, ink, border and focus tokens; reduced motion removes row transitions. All changes remain drafts until Save list.
- **Book ratings** reuse Jon Kantner’s supplied Animated Star Rating SVG and ring/fill/ray animations in the shared StarRatingInput. Increasing a rating pops newly selected stars in a 50ms stagger; saved initial values stay still. Five 44px targets stay on one row, with the description and optional No rating below. Public reviews require 1–5 stars; private reading can remain unrated. Matching static stars appear on saved books and review summaries. `src/star-rating.css` owns the component colors: the source gold on dark surfaces, a darker gold on light surfaces, and existing ink/focus tokens. Reduced motion selects instantly without burst effects. The source and MIT credit are in EXTERNAL_SOURCES.md.
- **Discovery** adds a paged Google Books row to the default Discover view and personal library. It requests at most ten titles per page, excludes already saved books, and caches each page briefly. API failures retain a small collection of existing recommendations and offer retry.
- **Recommendation feedback** appears as two compact controls beside ranked books: More and Pass. The full action is available to assistive technology and on hover. A choice refreshes the reader's picks; Discover's wider catalogue row excludes books already shown as recommendations. Positive and negative signals stay private and influence later ranking.
- **Reading Orbit** saves three private favorite books as taste anchors for recommendations, reader suggestions, and feed order. Completing or updating it reveals the chosen jackets moving around a shared center. The movement pauses offscreen or in a hidden tab; reduced-motion mode keeps the same composition still. The ordinary search can show all editions, while recommendation surfaces omit bundles, anthologies, guides, and derivative editions.
- **AI book picks** are an explicit Orbit choice. Keep its disclosure in the same form as the three favorite covers. Home labels the source and loading state in a small line above the shelf; avoid an extra large panel or placeholder jacket. The choice uses the existing surface and accent tokens in both themes.
- **Profile and settings** separate the public reading corner from account management. The profile holds identity, shelves, posts, and reviews, with a gear icon opening a dedicated settings route for personal details, reading goal, community safety, and account controls.
- **Profile images** open in a full-screen viewer when selected. The owner can replace or remove the avatar or banner from small controls on the image; other readers only see the viewing action. Controls appear on hover/focus and stay visible on touch layouts. Removal requires confirmation. Image controls live on the profile, not in Settings.
- **Reading circle** shows reader profiles as compact tiles with a banner, avatar, public bio and follow action. Uploaded banners appear when present; otherwise restrained colors from the Shelves palette distinguish cards. On a reader profile, the follow action sits beside follower counts, while mute, block and report live in a small actions menu.
- **Featured animation** uses the supplied GSAP and SplitType script with a separate integration layer for real data, responsiveness, theme and keyboard behavior. The embedded shelf uses the exact page canvas color in both themes. Its original license is under `public/featured-shelf/`.
- **Routes, dialogs, form states and pick ranking** retain the ownership and behavior in UX-CONTRACT.md.

## Runtime mapping

- **Icons** use the shared authored 24px SVG set in `components.tsx`, with consistent stroke weight and semantic theme colors. Decorative SVGs stay hidden from assistive technology; controls keep text labels or explicit accessible names. Do not use emoji or Unicode arrows, checks, flowers or close marks as UI icons.
- **Settings** use a main profile/security column and a secondary language/community column, stacking below 1100px. The profile preview reflects unsaved name and bio edits. Reading-goal artwork uses actual library covers, yearly progress and selectable goal presets; saving remains explicit. Image editing stays on the profile. Security actions retain password confirmation and account-deletion safeguards.
- **Administration** uses icon-led navigation and actionable queue totals. The owner-only usage panel charts actual daily registrations, posts, reviews and latest reading-record updates over 7 or 30 UTC days. A data table exposes exact values. Distinct saved-activity readers and unexpired-session readers have separate, literal labels; neither implies page views or live presence. Loading, error/retry and empty states never display invented statistics.

`src/layout-overhaul.css` owns the final semantic palette, page width, gutters, card padding, and shared responsive spacing. It loads after `src/design.css` so its rules resolve earlier page-specific styles consistently. The light theme maps the same tokens on `html[data-theme="light"]`. `src/design.css` maps them to utilities; `src/app.css` and `src/editorial.css` provide the underlying components and editorial details. The isolated shelf uses its supplied CSS and aligns its canvas, theme and typography through `public/featured-shelf/shelves.css`.

### Rating and copy refinement

New stars are outlined until selected. Captions use Bad read / Okay / Good / Great / Instant classic. Reading dialogs omit the repeated synopsis and decorative kicker, collection editors use short headings, and generic page introductions are removed. Standard status shelves omit duplicate per-book status text; mixed custom shelves retain it.

