# Memory Lane: redesign notes

The scene is an older home in Mylapore: limewashed plaster, a teak window with an iron grille, red oxide flooring, an Athangudi tile border, a folded sari and a brass lamp. The palette comes from those materials. Photographs arrive as paper prints; the calendar and every name, date and family note remain real HTML. The family page uses the same paper and ink, with an album and handwritten journal entries.

Newsreader supplies the headings, Atkinson Hyperlegible the body and captions, and Caveat only the photo captions and family journal. Patient text starts at 20px, conversation captions at 26px, and controls at 56px. Text sits on opaque paper in every daypart. Narrow screens scroll naturally so the dialogue never covers a photograph or note.

## Artwork and credits

- `mylapore-day.webp` and `mylapore-night.webp` were generated with OpenAI's built-in image-generation tool, then compressed to WebP. They are AI-generated illustrations, not drawings made by hand or photographs of a real home. No stock room artwork was added.
- Prompt set, condensed: create a wide, restrained gouache-and-pencil illustration of a lived-in older Mylapore home. Place a wooden shuttered window with iron grilles at the far left, neem foliage outside, pale limewashed plaster with open wall space, red oxide floor and an Athangudi floral tile border, a wooden bench with a folded sari and brass tumbler at lower left, and a slender brass kuthuvilakku at far right. Keep the perspective and lighting coherent; no people, lettering, UI, frames or calendars. A follow-up removed a painted clock so time would be live HTML. For the night edit, preserve the room's geometry and objects; change only the lighting to an indigo exterior and a small amber lamp flame, with readable warm plaster and no daytime sunlight.
- The original generated PNGs remain in the local Codex image directory. The two final project assets are the WebP files beside this note; the app requires only those files.
- Existing family photographs in `web/photos/` were retained. The repository README credits them to [Unsplash](https://unsplash.com/license) under the Unsplash License, and explains that the people photographed are not the fictional characters. Individual photographer/source-page provenance was not reconstructed in this redesign.
- Fonts load from Google Fonts. [Newsreader](https://github.com/productiontype/NewsReader/blob/master/README.md), [Atkinson Hyperlegible](https://github.com/googlefonts/atkinson-hyperlegible/blob/main/README.md), and [Caveat](https://github.com/google/fonts/blob/main/ofl/caveat/OFL.txt) use the SIL Open Font License 1.1. No font binaries were added to this repository. The README's older Fraunces credit is superseded by Newsreader in this UI.
- Meera's portrait and live avatar continue to come from the existing Voqalize SDK.

## What changed beyond appearance

The hidden-name game also hides the name in image alternative text. The photo picker is a keyboard-operable button. Failed uploads and failed memory saves show an inline message; a failed save keeps the draft open. Clearing notes now stores an empty journal, so reloading does not immediately recreate the sample notes. Store exports and storage keys are unchanged.

The entire call block in `app.js` was compared byte for byte with its starting version. The session request, Pipecat transport, avatar mount, event handlers, disconnect behavior and test hook remain intact. Hash checks also confirmed that `brain/` and `web/config.js` were unchanged. All edited or added project files are inside `web/`.

## Verification

Headless Chrome loaded the actual ES modules and SDK imports through the local static server. Tests used isolated browser storage, not the user's browser profile.

- Exercised revealed Ravi, hidden-name Ravi, wedding, the family album and today's calendar at 1440×900, 1280×800, 1024×768, 768×1024, 390×844 and 320×740. Checked horizontal overflow, caption size, patient control heights and the stage/dialogue boundary.
- At 1440×900 and 390×844, exercised morning, afternoon, evening and night with connecting, listening and speaking visual states. Captured each of these combinations and the five command views. These connection-state checks set the documented body data attributes; they are not live connection tests.
- Verified the first-visit note and native-dialog keyboard focus; reduced-motion captions appear immediately and no CSS animation remains running.
- Verified that `caregiver_note` and `repeat_note` write to the journal without changing the patient stage.
- Added a memory with a real local test photo, story and guidance; reloaded; edited guidance; reloaded; removed the memory; reloaded. Confirmed the uploaded image was resized to 589×720. Also checked name/language/today persistence, clear-notes persistence, reset to the six sample memories and the empty-album message.
- 57 layout checks passed. Thirteen axe-core WCAG A/AA scans across the intro, patient dayparts, family page and editor reported no violations. No page JavaScript errors occurred. These automated checks do not establish complete WCAG conformance.
- JavaScript syntax checks and `git diff --check` passed.
- With normal motion enabled, verified that the caption finishes typing and the night scene reaches its final lighting. A broken image produced upload feedback; an injected storage-quota failure kept the editor open with its unsaved draft.

Not verified: a real microphone call, live agent speech and avatar animation, actual screen-reader announcements, Safari/Firefox, physical touch devices or usability with older adults. The live call needs a microphone and running agent. Browser checks preserve its code but cannot prove the service is reachable.

Preview with `python3 -m http.server 5173 -d web`, then open `http://localhost:5173`. Nothing was committed, pushed or deployed.
