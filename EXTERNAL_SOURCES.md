# Shelves external sources

Source credits for adapted interface elements, fonts and artwork used in Shelves. Updated 1 December 2026. Entries describe the source records retained in the project; unknown original links are marked rather than guessed.

## Sign-in and registration greeting

- **Element:** breathing “Hello” and reader-name animation in the authentication dialog.
- **Animation source:** HTML/CSS snippet supplied by the user in chat on 30 November 2026. It animates a variable font's `wght` axis from 100 to 900 over three seconds. An original CodePen or demo URL was not supplied.
- **Font source:** Typeforward TF Mix variable preview font, [original font file](https://typeforward.com/wp-content/uploads/public-preview-fonts/TFMixVF.woff2).
- **Project files:** `src/forms.tsx`, `src/editorial.css`, `public/fonts/tf-mix-variable.woff2` and `public/fonts/README.md`.
- **Shelves adaptations:** confined to the greeting; warm theme accent for the name; live name/username updates; stable text measurement; responsive layout; static reduced-motion fallback; locally served font.
- **Licence record:** the supplied snippet and font download did not include a separate licence file. No broader licence is attributed to them in this register.

## Front-page animated book display

- **Element:** interactive shelf of recommended books on Home, with jacket/spine effects, animated pages and description transitions.
- **Original demo:** [CodePen by Filip Zrnzevic](https://codepen.io/filipz/pen/PwwbrYo).
- **Earlier inspiration:** the original stylesheet credits [realvjy on CodePen](https://codepen.io/realvjy) for the book-cover effect. No specific pen URL for that earlier inspiration is recorded.
- **Project files:** `src/FeaturedShelf.tsx`, `src/featured-shelf.html`, `public/featured-shelf/script.js`, `public/featured-shelf/style.css`, `public/featured-shelf/shelves.js` and `public/featured-shelf/shelves.css`.
- **Shelves adaptations:** real ranked book data and jackets; book-detail navigation; keyboard interaction; responsive sizing; selected-book state; light/dark theme synchronization; reduced-motion handling.
- **Licence record:** the demo's retained MIT notice credits Filip Zrnzevic and is stored in `public/featured-shelf/LICENSE.txt`. Keep this notice with the adapted demo. The bundled libraries and fonts have their own source records below.

## Animated book-rating stars

- **Element:** expanding star rings, popping fills and staggered spark rays when selecting a higher book rating.
- **Creator:** Jon Kantner.
- **Original demo:** [Animated Star Rating on CodePen](https://codepen.io/jkantner/pen/BarvVNa).
- **Supplied source:** `animated-star-rating.zip`, provided by the user on 1 December 2026. Its README identifies the original pen and records an iOS Safari fix dated 23 September 2023.
- **Project files:** `src/StarRating.tsx`, `src/star-rating.css`; shared by private reading ratings and public book reviews. Matching static SVG stars appear in saved shelves, journal entries, book summaries and public review posts.
- **Shelves adaptations:** React state instead of the demo's global form/reset script; existing ratings and other form fields stay intact; unique input IDs; native keyboard/radio behavior; hover descriptions; optional No rating for private records; required 1–5 public rating; disabled state while saving; 44px star targets; light/dark colors; reduced-motion support. Saved ratings render without an entrance animation.
- **Licence record:** the supplied MIT notice credits Jon Kantner (2026) and is retained verbatim in `public/credits/animated-star-rating/LICENSE.txt`, alongside the original README. Keep that notice with the adapted geometry and animation keyframes.

## Assets bundled with the book display


| Asset | Source record | Local files | Recorded version or licence information |
| --- | --- | --- | --- |
| GSAP | [GSAP](https://gsap.com), credited to Jack Doyle / GreenSock in the file header | `public/featured-shelf/gsap.min.js` | Header identifies 3.12.7 and points to the [GSAP standard licence](https://gsap.com/standard-license). |
| CustomEase | [GSAP](https://gsap.com), credited to Jack Doyle / GreenSock in the file header | `public/featured-shelf/CustomEase.min.js` | Header identifies 3.12.7 and carries its own licence reference. |
| SplitType | [Luke Peavey's SplitType](https://github.com/lukePeavey/SplitType) | `public/featured-shelf/split-type.min.js` | File header credits Luke Peavey and identifies 0.3.4. |
| Cabinet Grotesk | Font name recorded in the inherited shelf stylesheet; original download URL not recorded | `public/featured-shelf/cabinet-medium.woff`, `public/featured-shelf/cabinet-extrabold.woff` | Used by the shelf and app typography. A separate font licence file is not present in this asset directory. |
| CSS normalization | Inherited with the shelf demo; original download URL not recorded | `public/featured-shelf/normalize.css` | No version or licence header is retained in this file. |

## Shelves logo and derived icons

- **Source:** SVG supplied by the user as `download.svg`; an external creator or original public URL was not supplied.
- **Project files:** `public/branding/shelves.svg`, `public/branding/shelves-loading.svg`, `public/branding/icon.svg` and the associated PNG icons.
- **Shelves adaptations:** loading animation without the wordmark; square app/favicon versions; rasterized icon sizes; reduced-motion support.
- **Detailed source record:** `public/branding/SOURCES.md`.

## Keeping the register current

The short book-stacking welcome shown after successful authentication is custom Shelves CSS in `src/layout-overhaul.css` with markup in `src/forms.tsx`; it does not come from an external demo. The breathing text used before sign-in remains credited separately above.

For each new external interface element, record its name, creator, original demo/download link, local files, Shelves adaptations and any retained licence or attribution file. Keep original credits alongside copied assets. If a snippet arrives without a source link, record that and add the link when it becomes available.

Ordinary npm dependency versions remain in `package.json` and `package-lock.json`.
