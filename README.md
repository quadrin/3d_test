# Jerusalem: Age of Herod — a magical 3D sandbox

A Wizard101-style third-person 3D sandbox set in a stylized Jerusalem at the height
of Herod the Great's building program (ca. 20 BCE). Chunky bright low-poly look,
a big-headed wizard with a pointy hat, spell casting, floating collectibles, and
zone banners — with the Second Temple gleaming on its platform as the centerpiece.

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
| **W A S D** | move (hold **Shift** to sprint) |
| **drag mouse** | orbit camera |
| **scroll wheel** | zoom |
| **Space** | jump |
| **click** | cast Ember Bolt (costs 10 mana, regenerates) |

## The city

- **The Temple Mount** — Herodian platform with pilaster strips, the gold-faced
  Second Temple with roofline spikes, the altar court, a royal-stoa colonnade,
  and the grand southern staircase.
- **The Antonia Fortress** — four-towered garrison at the mount's NW corner.
- **Herod's Palace** — western platform with the three towers: Phasael,
  Hippicus, and Mariamne.
- **The Lower City** — limestone flat-roofed houses, striped awnings, a market
  square with stalls and a well, wandering citizens.
- **The city wall** — crenellated ring with towers and a southern gate.
- **Beyond the walls** — the Kidron Valley and the olive-covered slopes of the
  Mount of Olives.

## Quest

Recover the **12 lost scrolls** scattered across the mount, the streets, the
palace, the market, and the hills outside the walls. Zone banners announce each
district as you explore.

## Tech

Single `main.js` ES module on Three.js r160 (vendored). Procedural everything:
terrain with vertex colors, buildings from primitives, canvas-texture clouds and
glows, a simple particle system for spells and sparkles, circle colliders plus a
step-height check for the platform cliffs.
