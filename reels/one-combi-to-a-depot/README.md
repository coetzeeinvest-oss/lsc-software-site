# Reel: "From one combi to a depot in 4 moves"

29 seconds, 1080×1920, 30fps. Built as a time-driven HTML animation (`index.html` + `reel.js`),
so every frame is a pure function of time and renders identically every run.

Output: `media/videos/liftme-one-combi-to-a-depot.mp4` (poster: `media/videos/posters/liftme-one-combi-to-a-depot.webp`)

## Re-render

```bash
cd reels/one-combi-to-a-depot
node render.mjs                     # picture + sound (about 70 seconds)
node render.mjs --silent            # picture only
node render.mjs --stills 2.7,12.4   # PNG stills of chosen seconds into ./stills (git-ignored)
```

Needs node + playwright + ffmpeg, and for the sound `python3` with `numpy` and `scipy` (`pip install numpy scipy`).
Open `index.html` in a browser to preview the picture in real time, or `index.html?t=12.5` for a single frame.

## Sound

The sound is synthesised from scratch by `audio.py` (no samples, no licensed music, nothing to credit):
an original 120 BPM bed in C (minor-key pad in the hook, beat drops in at 3.0s, breakdown and riser into a
finale hit at 27.0s) plus about 100 sound effects timed from the animation itself. `reel.js` exposes the cue
sheet (`window.AUDIO_EVENTS`, built from the same constants that drive the picture) so sound and picture can
never drift apart when the timeline changes. Mastered to -14 LUFS, 48 kHz stereo AAC, like the other reels.

Effects include: group-chat pings, typing ticks, a paint-sweep swish, level-up chimes at each upgrade, pops as
cards arrive, taps, a bell for the holiday request, a success chime on Accept, suitcase thuds, a phone ring on
Call first, and a van horn (two beeps) when the second combi parks.

To make variants for posting with in-app music, run `python3 audio.py events.json out.wav --no-music`
(effects only) or `--no-sfx` (music only). `events.json` is the cue sheet from `window.AUDIO_EVENTS`.

## Timeline

| Time | Scene | On-screen text |
|------|-------|----------------|
| 0–3s | Plain white combi, group chat pinging (unread climbs to 147) | Every depot started as one combi and a WhatsApp group. |
| 3–7.2s | **Move 1, beat A.** Portal on its own web address; the combi gets painted, livery band and the LiftMe logo | Move 1: Look like the operator you're becoming. |
| 7.2–10.8s | **Move 1, beat B.** Three example operators, each with a combi in their own colours, their own logo, name and web address | Your logo · Your colours · Your web address |
| 10.8–16.4s | Routes repeat, trips log, invoice appears; combi gets a live tracking pin | Move 2: Run it from one system. Routes repeat. Trips log. Invoices follow. |
| 16.4–21.2s | Parent books a holiday lift, operator taps Accept; combi gets a roof rack | Move 3: Earn in the holidays. (Off Season) |
| 21.2–26.0s | Client risk list, tap Call first; combi fills with families | Move 4: Know who to call before they leave. (Client risk) |
| 26–29s | Second combi pulls up beside the first | From R499/month · Month-to-month · No setup fee · Comment DEMO · From one combi to a full depot. |

Copy lives in `index.html`; timings (`T`) and animation in `reel.js`. The LiftMe combi wears the real
LiftMe mark (door medallion and roof sign). The three example operators (Lagoon, Jacaranda, Protea)
are illustrative: change their names, colours and glyphs in the `OPERATORS` list in `reel.js`. Fonts are Plus Jakarta Sans
(static instances in `fonts/`), colours are the site's brand tokens from `styles.css`.

## Caption

Growing a school transport business isn't about working harder. It's about looking professional, running from one system, using the quiet months, and keeping the families you've got. That's LiftMe, from one combi to a full depot. Month-to-month, no setup fee, live in days. Comment DEMO 👇

Optional closer: Do the maths with your fare: what does one extra family pay you a month?
