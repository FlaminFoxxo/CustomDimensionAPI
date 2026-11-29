# Shattered Sky: Model Briefs (Phase 3, the Skyshards)

These briefs are the contract between **Blockbench work** (done in a Claude Code session on a PC with the
[Blockbench MCP](https://github.com/jasonjgardner/blockbench-mcp-plugin) plugin) and the **add-on code**
written in the cloud session. The code references every identifier, file path and bone name below, so keep
them **exactly** as written. Shapes, proportions, colours and extra detail bones are free to improve.

## Conventions (all models)

| Rule | Value |
|---|---|
| Blockbench project type | **Bedrock Entity** for mobs, bosses, projectiles and held items; **Bedrock Block** for block models |
| Geometry | Cubes only (no meshes), box UV unless stated. 16 px = 1 block. Front faces **north** (Blockbench's default front for Bedrock entities) |
| Root bone | Every entity model has a bone named **`root`** at pivot `[0, 0, 0]`; every other bone sits under it |
| Source file | Save the Blockbench project as `ShatteredSky/models_src/<name>.bbmodel` |
| Geometry export | `ShatteredSky_RP/models/entity/shsky/<name>.geo.json`, identifier **`geometry.shsky.<name>`** (block models: `ShatteredSky_RP/models/blocks/shsky/<name>.geo.json`) |
| Animation export | `ShatteredSky_RP/animations/shsky/<name>.animation.json`, identifiers **`animation.shsky.<name>.<anim>`** |
| Texture export | `ShatteredSky_RP/textures/entity/shsky/<name>.png` at the stated size. Block model textures: 16×16 tiles in `ShatteredSky/textures_src/blocks/<texture>.png` |
| Glow | Paint glowing parts **in the main texture** and set those pixels to roughly **40% opacity** (alpha ≈ 100), never fully transparent. Models with glow use the `entity_emissive_alpha` material, which makes partly transparent pixels glow; every other pixel stays fully opaque. No separate emissive file |
| Translucency | `gale_wisp` and `gale_gust` use `entity_alphablend` instead, so their transparency is real transparency (they have no glow) |
| Animation timing | Seconds. "loop" = `"loop": true`. One-shot attack animations must end back in the rest pose |
| Pivots | Put each limb's pivot at its joint so the code's head-look and walk animations rotate correctly |

**Do not edit** generated folders (`ShatteredSky_BP/blocks`, `items`, `recipes`, `loot_tables`,
`ShatteredSky_RP/textures/blocks|items`, `texts`, `attachables`, `models/blocks/shsky/{slab,stairs,wall}.geo.json`)
or anything under `ShatteredSky_BP/scripts`. The cloud session owns those.

**Committing:** only commit `models_src/`, `ShatteredSky_RP/models/entity/shsky/`, `ShatteredSky_RP/animations/shsky/`,
`ShatteredSky_RP/textures/entity/shsky/`, the block-model files named below and their textures. Run
`git pull --rebase origin claude/shattered-sky-addon-ogo1ar` before every push, because both sessions push to that branch.

---

## Mobs

| Name | Size (blocks, W×H×L) | Texture | Required bones (parent → children) | Animations (`animation.shsky.<name>.*`) | Palette and look |
|---|---|---|---|---|---|
| `skywhale` | 4.5 × 4 × 12 | 256×128 | `root` → `body` → `head` (→ `jaw`), `tail_base` → `tail_mid` → `tail_fluke`, `fin_left`, `fin_right`, `back_garden`, `harness` | `swim` (loop, 4 s: slow body wave, tail fluke up and down, fins sweep), `idle` (loop, 6 s: gentle drift), `bump` (0.6 s: head nod when fed) | Cream `#F2E8D0` body, gold-leaf barnacles `#E3C25A`, sky-blue glowing belly stripe `#8FC8F0` (glow), sail-like fins, a tiny grassy island with one Goldwood tree on its back (`back_garden`). `harness` is a saddle with straps and gold buckles; the code hides it until the whale is harnessed. Add locators **`seat_0`–`seat_3`** on the back for riders, front to rear |
| `gale_wisp` | 0.6 × 0.6 × 0.6 | 64×64 | `root` → `core`, `swirl_1`, `swirl_2`, `swirl_3`, `tail` | `float` (loop, 2 s: core bobs, the three swirls rotate at different speeds), `attack` (0.5 s: swirls pull in, then burst out) | Translucent white-cyan swirl ribbons `#E8FBFF`/`#9FE6F5` around a glowing gold core `#FFD45A` (emissive). Ribbons are thin flat cubes |
| `shardling` | 1.0 × 1.2 × 1.0 | 64×64 | `root` → `body` → `head`, `crystals`, `arm_left`, `arm_right`, `leg_left`, `leg_right` | `walk` (loop, 1.2 s), `idle` (loop, 3 s), `curl` (0.6 s: tucks into a ball, ends curled), `roll` (loop, 0.5 s: whole body spins forward while curled) | Knee-high Skystone golem `#CFC8B8` with pale-gold crystal spikes `#F6E7A8` on its back (`crystals`). **Second texture** `shardling_storm.png`, same UV: Stormslate `#4A5268` with blue-violet crystals `#7FB8FF`/`#C77DFF` |
| `lumenari_sentinel` | 1.2 × 2.6 × 0.8 | 128×128 | `root` → `body` → `head` (→ `visor`), `hand_left`, `hand_right`, `lance` (child of `hand_right`), `shield` (child of `hand_left`) | `dormant` (loop: kneeling, still), `awaken` (1.5 s: rises from kneel), `float` (loop, 3 s: hovers, hands drift), `thrust` (1.2 s: 0.8 s wind-up raising the lance, then a fast stab), `pulse` (1 s: arms spread, visor flare) | A hollow white-stone statue `#EDE8DC` with gold filigree `#E3C25A`. Glowing blue visor `#8FC8F0` and filigree lines (emissive). Hands float, detached from the body. Lance and round shield in Lumenari gold |
| `stormhawk` | 0.9 × 0.7 × 0.9 | 64×64 | `root` → `body` → `head` (→ `beak`), `wing_left` (→ `wing_left_tip`), `wing_right` (→ `wing_right_tip`), `tail`, `leg_left`, `leg_right` | `fly` (loop, 0.6 s flap), `glide` (loop, 2 s: wings held, slight sway), `dive` (loop: wings folded), `perch` (loop: standing, head turns) | Slate-grey falcon `#5E6678` with electric-blue feather tips `#7FB8FF` and crackling eyes `#E8F4FF` (both emissive) |
| `sunmoth` | 0.5 × 0.3 × 0.5 | 32×32 | `root` → `body` → `head`, `wing_left_upper`, `wing_left_lower`, `wing_right_upper`, `wing_right_lower` | `flutter` (loop, 0.25 s) | Pale-yellow moth `#F5E6A8`, gold-dusted wings `#E3C25A`, glowing abdomen `#FFF2B0` (emissive). Wings are flat planes |

## Boss and boss parts

| Name | Size | Texture | Required bones | Animations | Look |
|---|---|---|---|---|---|
| `tempest_colossus` | 5 × 9 × 3 | 256×256 | `root` → `waist` → `chest` → `head` (→ `eye`), `core`, `shoulder_left` → `arm_left` → `forearm_left` → `fist_left`, `shoulder_right` → `arm_right` → `forearm_right` → `fist_right`, `crown` (→ `crown_shard_1`–`crown_shard_6`), `back_spires`; `waist` → `leg_left` → `shin_left`, `leg_right` → `shin_right` | `idle` (loop, 4 s), `walk` (loop, 2 s), `stomp` (1.6 s: foot raised for 0.8 s as the telegraph, slam at 0.8 s), `gust` (2.0 s: arms drawn back for 1.0 s, forward push at 1.0 s), `lanes` (1.5 s: arms raised, core flares, strike at 1.5 s), `hover` (loop, 3 s: phase 2; floats with legs dangling), `stagger` (loop, 1 s: slumped while the shield is down), `assemble` (4 s intro: every limb flies in from scattered positions and locks together), `death` (3 s: crumbles, limbs drop, ends hidden or collapsed) | A titan of storm-dark rock `#3A4258` bound with Lumenari bronze `#B08A34`. A blue-white lightning **core** in the chest `#E8F4FF`/`#7FB8FF`, a single glowing **eye**, and glowing crack lines across the limbs (all emissive). A crown of six floating rock shards orbits the head (`crown`; the code may spin it) |
| `storm_conduit` | 1 × 1.5 × 1 | 64×64 | `root` → `base`, `crystal`, `ring_1`, `ring_2` | `spin` (loop, 2 s: crystal turns, rings counter-rotate), `shatter` (0.8 s) | A rock pylon `#4A5268` topped by a floating electric-blue crystal `#7FB8FF` (emissive) circled by two bronze rings |

## Projectiles and held items

| Name | Size | Texture | Required bones | Animations | Look |
|---|---|---|---|---|---|
| `stormcaller_spear_thrown` | 0.2 × 0.2 × 1.6, pointing along **north** | 32×32 | `root` → `spear` | none | Aurium shaft `#E3C25A`, a Stormglass head `#4F8CFF` with a white core (emissive) |
| `gale_gust` | 0.6 cube | 32×32 | `root` → `swirl` | `spin` (loop, 0.4 s) | White-cyan swirling wind ball, partly transparent |
| `static_orb` | 0.5 cube | 32×32 | `root` → `orb`, `spark_1`, `spark_2` | `crackle` (loop, 0.3 s: sparks jitter) | A blue-white electric orb (fully emissive) |
| `stormcaller_spear` (held) | 1.8 long | 32×32 | `root` → `spear` | none | Same design as the thrown spear. Add **display settings** (first-person right hand, third-person right hand, GUI) so it is held like a trident |
| `zephyr_fan` (held) | 0.8 wide open | 32×32 | `root` → `handle`, `fan_left`, `fan_right` | `open` (0.2 s), `gust` (0.4 s: a quick sweep) | A folding fan of Sunmoth silk `#F5E6A8` ribs on Goldwood `#8A6A3A`, with cyan wind motifs |

## Block models (Bedrock Block projects; at most 30×30×30 px, textures are 16×16 tiles)

| Model | Geometry id / file | Texture tile(s) (`textures_src/blocks/`) | Notes |
|---|---|---|---|
| Wind Chime | `geometry.shsky.wind_chime` / `models/blocks/shsky/wind_chime.geo.json` | `wind_chime.png` | Hangs from the block above: a small gold disc with five hanging tubes of different lengths. Name the tubes `tube_1`–`tube_5` |
| Sky Lantern | `geometry.shsky.sky_lantern` / `sky_lantern.geo.json` | `sky_lantern.png` | A hanging lantern: gold frame, pale glass panes, a glowing core |
| Updraft Vent | `geometry.shsky.updraft_vent` / `updraft_vent.geo.json` | `updraft_vent_top.png`, `updraft_vent_side.png` | A full block with a recessed bronze grille on top; material instances `up` and `*` |
| Tempest Altar | `geometry.shsky.tempest_altar` / `tempest_altar.geo.json` | `tempest_altar.png` | A waist-high Stormslate pedestal with a bronze socket bowl on top; bone `socket` holds the Storm Sigil when inserted |
| Storm Infuser | `geometry.shsky.storm_infuser` / `storm_infuser.geo.json` | `storm_infuser.png` | A workbench: an Aurium frame around a floating Stormglass crystal; bone `crystal` |

## Done means

- Every model above exported to its path with its exact identifier, required bones and listed animations.
- `npm install && npm run build` in `ShatteredSky/` still passes (it validates the whole pack).
- The `.bbmodel` sources are committed alongside, and the branch is pushed after a rebase.
