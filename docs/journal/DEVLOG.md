# Devlog

### We set the ground rules before writing more code
*29 December 2026 · Setup*

We agreed on how this portfolio gets built before adding anything else to it. Every meaningful step now gets a short story in this devlog, and commits stay small, with conventional messages. We decided to do this early because the reasons behind a decision are the first thing to fade, and a commit history alone rarely explains them.

### The first version of the portfolio is on GitHub
*29 December 2026 · Milestone*

We pushed the first working version: a single hero page where the portrait is drawn live out of text characters instead of shown as a photo. We ported the picture pipeline from an earlier terminal project to the browser, so contrast, sharpening and character mapping all run on a canvas with no image library. The portrait redraws itself for dark and light themes, glitches now and then like a misaligned screen, and holds still for visitors who prefer reduced motion.
