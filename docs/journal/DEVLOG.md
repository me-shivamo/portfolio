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

### The portrait now melts into the landscape
*29 December 2026 · Feature*

The GitHub page used to sit behind a link, and we suspected most visitors would never click it. So we moved the whole thing onto the landing page. As you scroll, the columns of the ASCII portrait slip down the screen like the old Doom screen melt, and the mountains rise out of the water where they land. It works because both pictures were already made of the same characters. The old `/github` address still leads to the right place.

### We start the story where the work starts
*29 December 2026 · Decision*

The first version of the flight opened with years of almost empty sea. It was true, but it kept people waiting for the part worth seeing. The timeline now begins in October 2025, when the regular work began, and older years and projects are no longer loaded at all. The start date is a single constant, so moving it later is a one-line change.

### One canvas setting made the portrait ten times faster
*29 December 2026 · Bug*

While testing on a machine without a graphics card, we found the landing page idling at 2 frames per second, and the previous version did the same. The portrait copies thousands of tiny characters per frame, and each copy went through an emulated graphics card. We now draw into an off-screen canvas kept in normal memory and send one finished picture per frame. The same machine went from 2 to about 20 frames per second.

### A deleted page kept reloading the site
*29 December 2026 · Bug*

After moving the GitHub page into the landing page, the development site reloaded itself every couple of seconds. The running dev server still remembered the route we had deleted, crashed when it looked for it, and told the browser to start over. Production was never affected. Stopping the server, clearing `.next/dev` and starting again fixed it, which is now our first step after removing a route.

### The page stopped explaining itself and started talking about the work
*29 December 2026 · Decision*

Our GitHub section spent its best lines describing how the landscape worked, and visitors learned more about the effect than about the projects. We removed that copy. Flying past a beacon now shows what was built there, in one line, and a click leads to its story. Repositories that belong together became one project, so fifteen of them turned into twelve products a stranger can understand.

### Every project now says why it exists
*29 December 2026 · Feature*

Each project has a page-wide story: what the product does, the idea behind it, what it is built with, links and pictures. We took the reasons from the projects' own notes instead of writing new ones, and left the reason out where the notes had none. Checking the notes against the code paid off, because one readme still named an AI provider the project had already replaced, and another had event dates that have since moved.

### Real screenshots, without anyone's real data
*29 December 2026 · Milestone*

Only two of the twelve projects have a public site that works today, so for the others we ran the apps themselves or used pictures they already ship with. The money manager is shown with its sample data, and the video editor with an openly licensed film, because its own sample clip showed a real actor. The pictures arrive as text characters and melt into the screenshot when they scroll into view, the same way the portrait melts into the landscape.

### Twenty screens became one
*29 December 2026 · Feature*

Our work section had grown to about 20 screens of scrolling on a laptop and 24 on a phone, because visitors flew past every project and then met all of them again in a long list. We kept the landscape and dropped the list. Now you pick a project, the camera flies along the coast to the day it began, and its beacon throws the screenshot into the air like a projector, with the story next to it. The whole site is two screens: the portrait and the work.

### The camera got a mind of its own
*29 December 2026 · Decision*

The flight used to be tied to the scroll bar, so every extra project made the page longer. We gave each project a camera position instead and move between them with a critically damped spring, which can change its target at any moment without a jolt. Scrolling is left alone, and projects open by click, arrow key, swipe or a direct link. Adding a project no longer adds any length.

### A click that froze the page for a third of a second
*29 December 2026 · Bug*

Pictures turn into text characters when they leave, and we were drawing those characters at the moment of the click, which blocked the page for 350 milliseconds or more. We now prepare them while the camera is still flying, resize the image off the main thread, draw in slices of five milliseconds and reuse the result when the picture goes. In the production build, two of the three switches we measured no longer block the page at all, and the third never for more than 87 milliseconds.

### Checking twelve projects on twelve screen sizes
*29 December 2026 · Milestone*

Fitting a whole story on one screen only works if it fits on every screen, so we wrote a check that opens each project at twelve sizes and looks for clipped text, covered pictures and wrapped buttons. It caught notes pushing pictures over buttons and text running out of room on small phones. Large screens show everything at once, laptops switch between the parts of the text, and small phones show the picture or the text. Phones held sideways are the one case where the text still scrolls a little.

### The last project got its reason
*29 December 2026 · Decision*

When we wrote the project stories, the tokenization project was the only one without an idea behind it, because its notes never gave one and we did not want to invent it. Now it has one, from the person who built it: put a piece of land on a blockchain and its ownership can be split, so anyone can own a fraction of it. All twelve projects now say why they exist.

### The calorie tracker shows its new face
*29 December 2026 · Feature*

Our calorie tracker was represented by a store banner, which says more about marketing than about the app. We replaced it with three screens from its redesign: the day at a glance, a lunch logged by saying it out loud, and the numbers behind the rings. They come straight from the design board at three times the size, so they stay sharp. The caption says that this version is still being built.

### The career became a long exposure of the night sky
*29 December 2026 · Feature*

After the GitHub landscape we wanted the LinkedIn profile to be just as much a place, and a list of jobs was the obvious thing to avoid. So one more screen of scrolling tilts the camera up from the mountains into the night, as if a camera shutter had been left open. Every role is a trail of light as long as the time spent there, and every post is a star that shines brighter the more people reacted to it. Opening a role turns the whole sky until its trail stands on top.

### We dropped the constellations once we saw the data
*29 December 2026 · Decision*

The first idea was one constellation per job. Then we read the profile and found that the roles overlap: for 13 months in a row, four of them were running at once. Constellations would have hidden that, and so does a list. Star trails show it by themselves, because time runs around the pole and roles from the same months lie side by side.

### Only what the profile says
*29 December 2026 · Decision*

LinkedIn has no public way to read a profile, so the roles and posts are a hand-kept file with the date we read them. Two internships have no description there, and the page leaves them without one instead of guessing. The degree has no dates either, so it became the pole star that everything else turns around. Numbers that only the owner can see, like post impressions, stay off the site.

### The land and the sky share one picture
*29 December 2026 · Feature*

The sky is drawn by the same shader as the mountains, so nothing had to be stitched together and the site still has no 3D library. On a machine without a graphics card it was a third slower than the land at first, because every character worked out the position of every star again. Doing that once per frame made both equally fast.

### A window nobody looked at made the page coarse
*29 December 2026 · Bug*

Our characters grow when a computer is slow, and in a real browser they had grown to their limit on a good machine. The window was behind another one, where browsers draw only one frame per second, and we took that for a slow computer. Frames that long are now ignored, so a page opened in the background is sharp when you get to it.
