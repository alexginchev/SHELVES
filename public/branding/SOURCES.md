# Shelves branding

- `shelves.svg`: user-supplied `C:\Users\User\Downloads\download.svg`, copied unchanged.
- `shelves-loading.svg`: derived from the supplied book/bookmark paths, with the wordmark removed and a looping CSS animation. Original artwork colors are preserved. Both assets honor reduced-motion preferences.
- `icon.svg`: static square adaptation of the supplied stacked-book paths on the Shelves paper color. `icon-32.png`, `icon-180.png`, `icon-192.png` and `icon-512.png` are rasterized from that SVG for browser-tab, touch and app-manifest support.
- `email-logo.png`: static 2× raster of the supplied `shelves.svg`, with animation styles removed and a warm paper background for transactional email. Embedded as a CID attachment so the logo does not require a separate image request.
- `shelves-static.svg` and `shelves-static-dark.svg`: still versions of the supplied wordmark for account forms, with light/dark wordmark colors. They keep the full logo visible immediately without waiting for an animation.
