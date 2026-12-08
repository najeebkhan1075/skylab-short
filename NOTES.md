# Skylab Fall — build notes
- Queue 4 #14. Duplicate check: not in made-videos-never-repeat.md /
  titles file; only story-queue-4.md #14. Facts verified 2026-12-08
  (NASA/Guinness/Space.com/Shire of Esperance): America's first space
  station, launched 14 May 1973 on final Saturn V; shield tore away
  taking one solar wing, first crew saved it with a parasol sunshade;
  three crews of three, 28/59/84 days; boosted higher Feb 1974 hoping
  for Shuttle rescue; shuttle delays + stronger solar activity puffed
  the upper atmosphere, drag brought ~77t station down 11 July 1979;
  aimed at Indian Ocean, held together longer, broke up low over
  Western Australia, ~2,450-mile debris trail, sonic booms, nobody
  hurt; Shire of Esperance A$400 littering fine (first from space),
  NASA never paid, California radio host Scott Barley's listeners
  paid it in 2009; pieces displayed in Esperance.
- Script 227 words, hand-trailing-in-water drag analogy. Voice
  avocado_v2:vdc_3756 speed 135, 64.432 s, 1933 frames @30fps,
  words.json scale 0.8947.
- World (bridge look/post unchanged: day az75/el48, golden az6/el7,
  ink #030303, plum #241726, grain OFF, no captions/labels): 3D
  Skylab (gold workshop, ATM windmill wings, main solar wings, Apollo
  capsule, parasol, torn shield), Saturn V + service tower + smoke,
  Earth/stars/atmosphere glow, Space Shuttle, Esperance outback town
  (verandah houses, ute, water tank, red hills), debris chunks +
  fireballs, giant blank ticket with green stamp ring, mission
  control (blank tracking screens, consoles, globe), pool analogy
  (toy boat, ripples), radio desk + coins, museum pedestal + bunting
  + confetti. 15 shots, flash f159, kicks burst 41.52 / booms 43.78.
  Music dead stop on shield tear, second on "NASA never paid".
- Audio: mix.wav -14.0 LUFS / -1.3 dBTP (ffmpeg ebur128 verified),
  music +3 standard section targets, SFX -6, cues.md written.
- tsc clean. Stills inspected (x_ rounds under heavy VM load):
  fixed camera distances/parallax, station path, fireball colour,
  rocket bands/smoke, tree/bush blocking, ticket size, astronaut
  placement, Earth land/cloud placement, wing angle. 5-frame
  env-mode 2K test verified frames 0-4 at 1440x2560 (see below).
- Workflow ~/workspace/skylab-workflow-render.yml: env-mode
  CHUNK_START/CHUNK_END/SCALE=1.3333, 20 chunks 0-96 … 1843-1932
  (1933 frames), %05d.jpeg, ffmpeg in BOTH render and stitch steps,
  image2 -framerate 30 before -i, explicit -map 0:v:0 -map 1:a:0,
  no -shortest, frame backup artifacts before encode, exact
  frame-count verify, stitch+QA. GitHub is render platform. Repo
  najeebkhan1075/skylab-short pushed WITHOUT workflow files (token
  has no workflow scope; add workflow via GitHub web UI, trigger,
  watchman). No trigger/Drive/TikTok done by builder.
- On finish verify exactly 1933 frames, 1440x2560, 30fps, ending,
  blackdetect; save out/skylab/video.mp4; Release v1.0; numbered
  delivery + Drive "3D 2k shorts" + title/hashtags (parent assigns
  number/platform).
