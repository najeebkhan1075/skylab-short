# Skylab Fall picture/sound timeline. DUR is the measured voice.wav
# duration; every beat is anchored to words.json / sentences.json.
import json
import os
import wave

FPS = 30
_HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(_HERE)
VOICE = os.path.join(ROOT, "voice", "voice.wav")


def _voice_dur():
    with wave.open(VOICE, "rb") as w:
        return w.getnframes() / w.getframerate()


DUR = _voice_dur()                       # 64.432 s (measured)
TOTAL = int(round(DUR * FPS))
fr = lambda f: f / FPS

WORDS = json.load(open(os.path.join(ROOT, "voice", "words.json"), encoding="utf-8"))


def word_start(word, occurrence=0):
    hits = [w for w in WORDS if w["word"] == word]
    return float(hits[occurrence]["start"])


def word_end(word, occurrence=0):
    hits = [w for w in WORDS if w["word"] == word]
    return float(hits[occurrence]["end"])


# sentence starts (exact, from sentences.json) -- the reliable anchors
SENT = {0: 0.0, 1: 5.29, 2: 10.183, 3: 14.174, 4: 18.404, 5: 23.137, 6: 26.969, 7: 31.597, 8: 33.467, 9: 35.63, 10: 39.515, 11: 43.48, 12: 47.206, 13: 51.117, 14: 54.897, 15: 56.29, 16: 59.698}

# ---- anchors from the narration (words.json / sentences.json) ----
# Legacy names kept so music.py / sfx.py / mix.py need no structural changes.
HOOK_END = SENT[1]                       # launch setting
SETTING_END = SENT[2]                    # three crews
HOOP = SENT[2]
SLIP = 7.07                              # launched
BURST = 31.597                           # Luckily, controllers could tilt
BURST_SENT = 33.467                      # Unluckily
BLAST = 41.517                           # burst apart in fire
WALL = 43.782                            # sonic booms
GALLONS = 14.745                         # shield ripped away
WAVE = 45.426                            # glowing chunks
TEA = 53.921                             # ticket
WAKE = SENT[12]                          # debris trail
SNAP = 41.517                            # burst moment
DIED2 = SENT[14]
LUCKILY = SENT[7]
UNLUCKY = SENT[8]
VAT = SENT[6]                            # drag / hand-in-water analogy
HOOPS = SENT[6]
STRAIN = 29.062                          # hand trailing
BALLOON = 18.088                         # parasol
POP = 17.366                             # saved it
AFTER = 41.517                           # burst / consequence
CENTURY = SENT[16]
THEATRE = SENT[16]                       # museum callback
STILL = SENT[16]
END = DUR

# music dropout: dead stop on the shield tear, warm return on the parasol save.
QUAKE = 14.745                           # "ripped away"
DROPOUT_START = QUAKE
RETURN = 17.366                          # "saved it with a parasol"
CRASH = SNAP
BOWL_ANALOGY = SENT[6]
LAKE = SENT[16]

SECTIONS = [
    ("hook", 0.0, HOOK_END),
    ("setting", HOOK_END, SETTING_END),
    ("action", SETTING_END, QUAKE),
    ("dropout", QUAKE, RETURN),
    ("return", RETURN, BOWL_ANALOGY),
    ("bowl", BOWL_ANALOGY, AFTER),
    ("consequence", AFTER, LAKE),
    ("callback", LAKE, DUR),
]


def words(path):
    return json.load(open(path, encoding="utf-8"))
