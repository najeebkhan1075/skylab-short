# Skylab Fall - soundtrack cue sheet

All sound is original: synthesized in numpy/scipy by `sfx_gen.py` / `instruments.py`, placed by `sfx.py` / `music.py`, mixed by `lean_mix.py` + ffmpeg limiter.
Voice = `voice/voice.wav` (avocado_v2:vdc_3756, speed 135), gain only. Music +3 dB standard section targets, SFX events -6 dB.

## Master loudness (ffmpeg ebur128)
- Integrated **-14.0 LUFS**, true peak **-1.3 dBTP** (target -14 / -1.2), 64.432 s, 48 kHz stereo 24-bit `mix.wav`.

## Music map (original march, Bb major, 120 bpm)

| time s | frame | music |
|---|---|---|
| 0.00 | 0 | hook: theme A1-A2 tutti, 7 whistlers, tuba/after-beats/snare; snare fill under 'fined NASA four hundred dollars for littering.' |
| 5.45 | 164 | setting: theme A1-A2 light (glock + fife, tuba on 1/3, horns on 2/4, light snare) |
| 9.40 | 282 | full band: theme A3-A4 (cymbal) under three crews aboard |
| 13.00 | 390 | action march: launch damage approaches, then control-room repeats |
| 13.80 | 414 | action: snare roll crescendo into the dead stop on the shield tear |
| 14.75 | 442 | DEAD STOP on the shield tear - held breath until the parasol save |
| 17.55 | 526 | warm return: pad Bb - Eb/Bb - Bb - F7, soft low brass, vibes: parasol, boost, solar drag |
| 27.15 | 814 | analogy: music-box theme A1 over the hand-trailing-in-water analogy |
| 39.65 | 1190 | aimed at the ocean, breakup: march returns, 6 whistlers, theme A1-A4 |
| 54.90 | 1647 | DEAD STOP on NASA never paid - comic held breath |
| 56.30 | 1689 | radio listeners pay: warm pad returns |
| 59.85 | 1796 | callback: museum finale, relaxed swung version, vibes, walking pizzicato bass, brushes |
| 63.95 | 1918 | final Bb chord on settled the bill, rings out to the end |

## SFX events

| # | time s | frame | cue | what | naive LU | applied LU | pan |
|---|---|---|---|---|---|---|---|
| 1 | 0.000 | 0.0 | amb_farm (bed) | outback evening air: breeze, birds (hook) | -29 | -29.0 | +0.00 |
| 2 | 1.500 | 45.0 | fire_whoosh | station streaks in fire over Esperance (hook) | -8 | -14.0 | +0.00 |
| 3 | 5.290 | 158.7 | family_murmur | launch crowd murmur at the pad | -10 | -16.0 | +0.00 |
| 4 | 7.070 | 212.1 | launch_rumble | Saturn V liftoff rumble | -9 | -15.0 | +0.00 |
| 5 | 7.070 | 212.1 | warning_clank | Saturn V ignition rumble + tower clank | -7 | -13.0 | +0.00 |
| 6 | 14.745 | 442.3 | amb_blast (bed) | thin-air rumble bed (shield tear, held breath) | -18 | -18.0 | +0.00 |
| 7 | 14.745 | 442.3 | doors_smash | shield and solar wing tear away: timber tear + rattle | -5 | -11.0 | +0.00 |
| 8 | 17.366 | 521.0 | amb_farm2 (bed) | warm air returns (parasol to museum finale) | -30 | -30.0 | +0.00 |
| 9 | 17.366 | 521.0 | empty_pop | parasol save: pop + relief | -5 | -11.0 | +0.00 |
| 10 | 18.088 | 542.6 | empty_swell | parasol opens: canvas swell | -10 | -16.0 | +0.00 |
| 11 | 26.969 | 809.1 | squeeze_creak | pool water drag: hand trailing, toy boat ripples | -9 | -15.0 | +0.00 |
| 12 | 29.062 | 871.9 | hands_strain | hand in water: soft whoosh + splash | -10 | -16.0 | +0.00 |
| 13 | 31.597 | 947.9 | release_clank | controllers tilt the station: console clank + clink | -10 | -16.0 | +0.00 |
| 14 | 41.517 | 1245.5 | exploded_hit | burst apart in fire: boom + debris rattle | -6 | -12.0 | +0.00 |
| 15 | 41.517 | 1245.5 | impact_boom | burst moment: soft boom, then quiet | -12 | -18.0 | +0.00 |
| 16 | 41.517 | 1245.5 | survived_clank | ticket handed over: quiet brass clanks | -11 | -17.0 | +0.00 |
| 17 | 43.780 | 1313.4 | sonic_boom | sonic boom over Esperance | -6 | -12.0 | +0.00 |
| 18 | 43.782 | 1313.5 | house_wreck | sonic booms rattle the town: whoosh + thud | -5 | -11.0 | +0.00 |
| 19 | 45.426 | 1362.8 | fall_whistle | glowing chunks scatter: whoosh + distant thuds | -6 | -12.0 | +0.00 |
| 20 | 47.206 | 1416.2 | chickens_gone | outback murmur, nobody hurt, relief | -13 | -19.0 | +0.00 |
| 21 | 53.921 | 1617.6 | cat_bell | ticket paper tap + brass clink (the fine) | -16 | -22.0 | +0.20 |
| 22 | 54.900 | 1647.0 | unpaid_sting | NASA never paid: deadpan thud | -9 | -15.0 | +0.00 |
| 23 | 58.860 | 1765.8 | coins_paid | radio listeners coins pay the fine | -8 | -14.0 | +0.00 |
| 24 | 59.698 | 1790.9 | crater_steps | museum steps at the finale | -16 | -22.0 | +0.00 |
| 25 | 60.498 | 1814.9 | theatre_step | quiet museum step 2/3 | -16 | -22.0 | +0.20 |
| 26 | 61.298 | 1838.9 | theatre_step | quiet museum step 3/3 | -16 | -22.0 | +0.00 |
| 27 | 63.532 | 1905.9 | final_chime | soft triangle chime on the final chord | -12 | -18.0 | +0.30 |
