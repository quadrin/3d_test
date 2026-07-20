# Jerusalem: Age of Herod — a 3D sandbox

A third-person 3D sandbox set in a stylized Jerusalem at the height of Herod the
Great's building program (ca. 20 BCE), rendered in a chunky, bright, toy-like
MMO style — big-headed characters, saturated colors, bouncy animation — with the
Second Temple gleaming on its platform as the centerpiece.

![screenshot](docs/screenshot.png)

## Run it

Any static file server works (ES modules can't load over `file://`):

```sh
python3 -m http.server 8000
# or: npx serve
```

Then open http://localhost:8000. No build step, no network needed — Three.js is
vendored in `vendor/`.

## Controls

| Input | Action |
|---|---|
| **Arrow keys** | move (hold **Shift** to sprint) |
| **drag mouse** | orbit camera |
| **scroll wheel** | zoom |
| **Space** | jump |
| **click** | sling a stone (costs 10 stamina, regenerates) |

## The city

- **The Temple Mount** — Herodian ashlar platform with pilaster strips, the
  gold-faced Second Temple with roofline spikes, the smoking altar court, a
  royal-stoa colonnade, and the grand southern staircase.
- **The Antonia Fortress** — four-towered garrison at the mount's NW corner.
- **Herod's Palace** — western platform with the three towers: Phasael,
  Hippicus, and Mariamne.
- **The Lower City** — limestone flat-roofed houses, striped awnings, a market
  square with stalls and a well, a colonnaded reflecting pool, wandering
  citizens.
- **The city wall** — crenellated ring with towers and a southern gate.
- **Beyond the walls** — the Kidron Valley and the olive-covered slopes of the
  Mount of Olives, strewn with rocks and desert scrub.

## Quest

Recover the **12 lost scrolls** scattered across the mount, the streets, the
palace, the market, and the hills outside the walls. Zone banners announce each
district as you explore.

## Graphics

HDR rendering with ACES tone mapping, bloom, and a vignette; a PMREM
environment map so gold and marble catch the sky; 4K soft shadows under warm
late-afternoon light; procedural canvas textures throughout (ashlar masonry
with drafted margins, veined marble, wind-streaked sand, woven robes); an
animated fresnel-water reflecting pool; altar smoke, brazier flames, drifting
dust motes, wheeling birds, and a sun with visible disc and glare.

## Tech

Single `main.js` ES module on Three.js r160 (vendored, including the
post-processing addons in `vendor/jsm/`). Procedural everything: terrain with
vertex colors, buildings from primitives, instanced rocks and scrub, a simple
particle system for fire, dust, and sparkles, circle colliders plus a
step-height check for the platform cliffs.
