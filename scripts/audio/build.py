"""Cut the flight's sound effects out of CC0 recordings from Freesound.

    python3 scripts/audio/build.py           # build public/audio/*.mp3
    python3 scripts/audio/build.py --report  # and print loudness, peaks and how bright each one is

Downloads each source once into assets-src/audio/ (gitignored), then trims, filters,
levels and encodes it with ffmpeg. Loops come out seamless and padded (see make_loop),
so the player can loop them without a click whatever the decoder does at the edges.
Every source is CC0 1.0; CREDITS.md lists them.
"""

import array
import json
import math
import os
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, 'assets-src', 'audio')
OUT = os.path.join(ROOT, 'public', 'audio')

SOURCES = {
    'embraer': 'https://cdn.freesound.org/previews/504/504723_7723777-hq.mp3',  # flood-mix, Embraer 175 take off and climb
    'rocket': 'https://cdn.freesound.org/previews/453/453369_7482766-hq.mp3',  # DylanTheFish, Rocket1
    'wind': 'https://cdn.freesound.org/previews/591/591664_9250976-hq.mp3',  # Nox_Sound, strong wind warehouse loop
    'drag': 'https://cdn.freesound.org/previews/452/452647_612689-hq.mp3',  # kyles, heavy metal drag on concrete
    'switch': 'https://cdn.freesound.org/previews/278/278205_4965320-hq.mp3',  # IanStarGem, switch flip
    'detent': 'https://cdn.freesound.org/previews/275/275630_5286375-hq.mp3',  # hanneswannerberger, tape machine switch
    'button': 'https://cdn.freesound.org/previews/615/615298_11120370-hq.mp3',  # bog.dan.0, big heavy button press
    'afterburner': 'https://cdn.freesound.org/previews/162/162242_1328296-hq.mp3',  # surrey_film, Eurofighter afterburner
    'impacts': 'https://cdn.freesound.org/previews/397/397596_3302499-hq.mp3',  # Nightflame, heavy impacts
    'blaster': 'https://cdn.freesound.org/previews/466/466867_8430571-hq.mp3',  # MikeE63, blaster shot
    'explosion': 'https://cdn.freesound.org/previews/165/165911_1445941-hq.mp3',  # Deganoth, explosion 1
    'whoosh': 'https://cdn.freesound.org/previews/486/486234_7254895-hq.mp3',  # BennettFilmTeacher, whip zoom whoosh
    'backfire': 'https://cdn.freesound.org/previews/385/385935_7097737-hq.mp3',  # Pól, engine backfire
    # Babo's skatepark (scene 4)
    'train-motor': 'https://cdn.freesound.org/previews/700/700034_14219512-hq.mp3',  # JotrainG, electric train motor idle
    'skate-roll': 'https://cdn.freesound.org/previews/504/504879_7708176-hq.mp3',  # rabbydaw, skateboard rolling
    'cracking-earth': 'https://cdn.freesound.org/previews/222/222521_255863-hq.mp3',  # uagadugu, cracking earthquake
    'thud': 'https://cdn.freesound.org/previews/536/536766_1415754-hq.mp3',  # egomassive, thud
    'skate-drop': 'https://cdn.freesound.org/previews/740/740121_14631530-hq.mp3',  # FOSSarts, skateboard drop
    'bin-hit': 'https://cdn.freesound.org/previews/405/405655_2469791-hq.mp3',  # apinasaundi, plastic trash bin hit
    'wood-impact': 'https://cdn.freesound.org/previews/803/803551_14398363-hq.mp3',  # agaisgsbs, wooden impact
    'dirt-fall': 'https://cdn.freesound.org/previews/504/504626_4437257-hq.mp3',  # leonelmail, very heavy body fall on dirt
    'rubble-bag': 'https://cdn.freesound.org/previews/691/691986_5287430-hq.mp3',  # Sadiquecat, bag of rubble tossed
    'rubble': 'https://cdn.freesound.org/previews/758/758580_11537497-hq.mp3',  # magnuswaker, rubble
}

# Loops: [source, start, loop length, crossfade, filters]. Low sample rate: all of them sit under 7 kHz
LOOP_RATE = 22050
LOOPS = {
    'engine-idle': ['embraer', 2.0, 6.0, 1.5, 'highpass=f=35,lowpass=f=4500'],
    'engine-roar': ['embraer', 15.0, 8.0, 2.0, 'highpass=f=30,lowpass=f=5500'],
    'rocket': ['rocket', 6.0, 8.0, 2.0, 'highpass=f=30,lowpass=f=6500'],
    'wind': ['wind', 2.0, 9.0, 2.0, 'highpass=f=60,lowpass=f=6000'],
    'grind': ['drag', 0.9, 2.4, 0.5, 'highpass=f=80,lowpass=f=5000'],
    'babo-motor': ['train-motor', 0.1, 1.8, 0.4, 'highpass=f=60,lowpass=f=2500'],
    'babo-roll': ['skate-roll', 0.3, 1.7, 0.4, 'highpass=f=60,lowpass=f=4000'],
}
LOOP_PAD = 0.15  # seconds of the loop's own tail before it and head after it

# One-shots: [[source, start, length, delay, gain dB], ...], filters, fade-out seconds[, fade-in seconds]
SHOT_RATE = 44100
SHOTS = {
    'click': [[['switch', 0.0, 0.3, 0, 0]], 'highpass=f=150,lowpass=f=9000', 0.08],
    'tick': [[['detent', 0.08, 0.16, 0, 0]], 'highpass=f=250,lowpass=f=8000', 0.06],
    'press': [[['button', 0.06, 0.75, 0, 0], ['impacts', 0.22, 0.9, 0.04, -6]], 'highpass=f=40,lowpass=f=7000', 0.3],
    'boost': [[['afterburner', 10.0, 3.6, 0, 0], ['impacts', 0.22, 1.2, 0, -3]], 'highpass=f=30,lowpass=f=6000', 1.6],
    'pew': [[['blaster', 0.0, 1.3, 0, 0]], 'highpass=f=120,lowpass=f=7000', 0.5],
    'hit': [[['explosion', 0.55, 4.0, 0, 0]], 'highpass=f=30,lowpass=f=7000', 1.8],
    'zip': [[['whoosh', 0.0, 0.42, 0, 0]], 'highpass=f=120,lowpass=f=7000', 0.12],
    'touchdown': [[['impacts', 0.22, 1.4, 0, 0], ['drag', 1.2, 1.4, 0.05, -8]], 'highpass=f=30,lowpass=f=6000', 0.6],
    'cough': [[['backfire', 0.0, 0.5, 0, 0]], 'highpass=f=50,lowpass=f=3500', 0.2],
    'babo-rise': [[['cracking-earth', 1.0, 1.4, 0, 0]], 'highpass=f=40,lowpass=f=3000', 0.7, 0.25],
    'babo-pop': [[['thud', 0.1, 0.35, 0, 0]], 'highpass=f=60,lowpass=f=2500', 0.12],
    'babo-land': [[['skate-drop', 0.18, 1.0, 0, 0]], 'highpass=f=50,lowpass=f=6500', 0.5],
    'babo-cone': [[['bin-hit', 0.0, 0.6, 0, 0]], 'highpass=f=90,lowpass=f=6000', 0.25],
    'babo-slam': [[['wood-impact', 0.70, 0.33, 0, 0], ['thud', 0.1, 0.35, 0, -4]], 'highpass=f=50,lowpass=f=6000', 0.12],
    'babo-smash': [[['dirt-fall', 0.3, 1.3, 0, 0], ['rubble-bag', 1.38, 1.0, 0.02, -2], ['rubble', 0.0, 1.0, 0.08, -6]], 'highpass=f=35,lowpass=f=6000', 0.6],
}

# Every file comes out at the same loudness (loops: integrated, one-shots: their loudest
# 400 ms), so the mix in engineAudio.js is the only place levels are set
TARGET_LUFS = -18.0
PEAK_CEILING = -1.5  # dBFS


def fetch(name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name + '.mp3')
    if not os.path.exists(path):
        req = urllib.request.Request(SOURCES[name], headers={'User-Agent': 'portfolio-audio-build'})
        with urllib.request.urlopen(req, timeout=120) as r, open(path + '.part', 'wb') as f:
            f.write(r.read())
        os.replace(path + '.part', path)
    return path


def decode(name, start, length, rate, filters='anull'):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(length), '-i', fetch(name),
           '-af', filters, '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-']
    return array.array('f', subprocess.run(cmd, capture_output=True, check=True).stdout)


def encode(samples, rate, path, bitrate):
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
           '-c:a', 'libmp3lame', '-b:a', bitrate, path]
    subprocess.run(cmd, input=samples.tobytes(), check=True)


def loudness(samples, rate):
    """(integrated LUFS, max momentary LUFS, sample peak dBFS) via ffmpeg's EBU R128 meter"""
    padded = samples + array.array('f', [0.0] * rate)  # so a short clip still fills a 400 ms window
    cmd = ['ffmpeg', '-v', 'info', '-nostats', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
           '-af', 'ebur128=metadata=1,ametadata=print:key=lavfi.r128.M', '-f', 'null', '-']
    err = subprocess.run(cmd, input=padded.tobytes(), capture_output=True, check=True).stderr.decode()
    momentary = [float(l.split('=')[1]) for l in err.splitlines() if 'lavfi.r128.M=' in l]
    integrated = float(err.rsplit('I:', 1)[1].split('LUFS')[0])
    peak = 20 * math.log10(max(abs(v) for v in samples) + 1e-9)
    return integrated, max(momentary), peak


def level(samples, rate, loop):
    integrated, momentary, peak = loudness(samples, rate)
    gain = TARGET_LUFS - (integrated if loop else momentary)
    gain = min(gain, PEAK_CEILING - peak)  # never push a peak past the ceiling
    k = 10 ** (gain / 20)
    return array.array('f', (v * k for v in samples))


def make_loop(name, start, length, fade, filters):
    """A seamless loop, padded with its own tail before and its own head after.

    The file is periodic from 0 to its end, so looping between LOOP_PAD and
    LOOP_PAD + length is seamless even if the decoder shifts the audio a little
    (mp3 encoder delay): any shift under LOOP_PAD lands on identical audio.
    """
    raw = decode(name, start, length + fade, LOOP_RATE, filters)
    n, x = round(length * LOOP_RATE), round(fade * LOOP_RATE)
    loop = raw[:n]
    for i in range(x):  # equal-power crossfade of the overrun into the start
        t = i / x
        loop[i] = raw[i] * math.sin(t * math.pi / 2) + raw[n + i] * math.cos(t * math.pi / 2)
    pad = round(LOOP_PAD * LOOP_RATE)
    return loop[n - pad:] + loop + loop[:pad]


def make_shot(layers, filters, fade, fade_in=0.003):
    mixed = array.array('f')
    for name, start, length, delay, gain in layers:
        part = decode(name, start, length, SHOT_RATE, filters)
        offset = round(delay * SHOT_RATE)
        need = offset + len(part)
        if len(mixed) < need:
            mixed.extend([0.0] * (need - len(mixed)))
        k = 10 ** (gain / 20)
        for i, v in enumerate(part):
            mixed[offset + i] += v * k
    attack = round(fade_in * SHOT_RATE)  # no click where the cut starts
    tail = round(fade * SHOT_RATE)
    for i in range(attack):
        mixed[i] *= i / attack
    for i in range(tail):
        mixed[len(mixed) - tail + i] *= (1 - i / tail) ** 2
    return mixed


def brightness(samples, rate):
    """Share of the energy above 2.5 kHz, where a sound starts to feel piercing"""
    def energy(filters):
        cmd = ['ffmpeg', '-v', 'info', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
               '-af', filters + ',astats=measure_overall=RMS_level:measure_perchannel=none', '-f', 'null', '-']
        err = subprocess.run(cmd, input=samples.tobytes(), capture_output=True, check=True).stderr.decode()
        return 10 ** (float(err.rsplit('RMS level dB:', 1)[1].split()[0]) / 10)
    return energy('highpass=f=2500:poles=2,highpass=f=2500:poles=2') / max(energy('anull'), 1e-12)


def main():
    os.makedirs(OUT, exist_ok=True)
    report = '--report' in sys.argv
    manifest = {'loops': {}, 'pad': LOOP_PAD}
    rows = []
    for out, (name, start, length, fade, filters) in LOOPS.items():
        samples = level(make_loop(name, start, length, fade, filters), LOOP_RATE, loop=True)
        path = os.path.join(OUT, out + '.mp3')
        encode(samples, LOOP_RATE, path, '64k')
        manifest['loops'][out] = length
        rows.append((out, samples, LOOP_RATE, path))
    for out, shot in SHOTS.items():
        samples = level(make_shot(*shot), SHOT_RATE, loop=False)
        path = os.path.join(OUT, out + '.mp3')
        encode(samples, SHOT_RATE, path, '96k')
        rows.append((out, samples, SHOT_RATE, path))
    with open(os.path.join(ROOT, 'src', 'audio', 'loops.json'), 'w') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')

    total = sum(os.path.getsize(p) for *_, p in rows)
    print(f'{len(rows)} files, {total / 1024:.0f} KB in public/audio/')
    if report:
        print(f'{"file":12} {"secs":>5} {"KB":>4} {"LUFS-I":>7} {"M-max":>6} {"peak":>6} {">2.5k":>6}')
        for out, samples, rate, path in rows:
            i, m, p = loudness(samples, rate)
            print(f'{out:12} {len(samples) / rate:5.2f} {os.path.getsize(path) / 1024:4.0f} {i:7.1f} {m:6.1f} {p:6.1f} {brightness(samples, rate):6.1%}')


if __name__ == '__main__':
    main()
