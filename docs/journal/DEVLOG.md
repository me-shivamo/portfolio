# Devlog

### We set the ground rules before writing more code
*29 December 2026 · Setup*

We agreed on how this portfolio gets built before adding anything else to it. Every meaningful step now gets a short story in this devlog, and commits stay small, with conventional messages. We decided to do this early because the reasons behind a decision are the first thing to fade, and a commit history alone rarely explains them.

### The first version of the portfolio is on GitHub
*29 December 2026 · Milestone*

We pushed the first working version: a single hero page where the portrait is drawn live out of text characters instead of shown as a photo. We ported the picture pipeline from an earlier terminal project to the browser, so contrast, sharpening and character mapping all run on a canvas with no image library. The portrait redraws itself for dark and light themes, glitches now and then like a misaligned screen, and holds still for visitors who prefer reduced motion.

### The GitHub page became a place you fly through
*29 December 2026 · Feature*

We wanted the GitHub page to say more than a grid of repository cards could, so we looked at the data first. It had a story in it: 196 contributions in the first six years, then 2,672 in 2026 alone. We turned every day into a patch of ground, drawn in the same text characters as the portrait on the first page. Days without contributions stay under water, busy ones rise into mountains, and scrolling flies the camera from open sea in 2020 into the mountain range of 2026. At the end the camera climbs until the mountains flatten into the familiar contribution graph.

### Two small shaders instead of a 3D library
*29 December 2026 · Decision*

We drew the landscape with plain WebGL and no new dependencies. One pass sends a single ray per character cell to find out what is there, and a second pass stamps the matching character from an atlas, so the picture is really made of text. We tested on a machine with no graphics card, where it managed about 5 frames per second, so the characters now grow a little whenever frames are slow. Visitors who prefer reduced motion get the flat graph instead of the flight.

### Private work can be shown without being exposed
*29 December 2026 · Decision*

Most of the work behind the mountains is private, so we decided to show some private repositories by name, marked as private and without a link. The site never holds a GitHub token. A script run by hand saves the details of an explicit list of repositories, so a new private one cannot appear by accident. Contribution counts and public repositories refresh by themselves every six hours, with a saved copy to fall back on.

### Two scrollbars were hiding in one CSS rule
*29 December 2026 · Bug*

A scroll-driven page needs the window to scroll, but ours had `overflow-x: hidden` on both `html` and `body`, which quietly turns the body into its own scroll container. The first page never showed it, because it fits on one screen. We moved the rule to `html` alone and the window took over again.

### Team projects joined the map
*29 December 2026 · Feature*

We added two private projects that live under other accounts, because leaving them out hid the work behind the tallest mountains. They carry a "Team project" label, so the page doesn't present shared work as one person's. The list of private repositories now takes a short description of our own as well, since notes written for teammates rarely make sense to a visitor.

### The dev server kept serving old styles
*29 December 2026 · Bug*

The new page would not scroll in development although the production build was fine. We blamed the long-running dev server first, but a restart changed nothing: Turbopack's cache on disk still held an old copy of the global stylesheet. Clearing `.next/dev/cache` fixed it. It is worth remembering when a style change seems to have no effect.
