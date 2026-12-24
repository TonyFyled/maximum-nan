# Voices

56 mp3 files, one per line in `src/core/lines.js` (mono, 44.1 kHz, 64 kbps, about -16 LUFS).

**These voices are synthetic.** They come from the stock voicepacks of a text-to-speech model, blended and heavily processed. None of them is a recording or a clone of a real person.

- Model: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0, Apache License 2.0, run locally through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT)
- The model is not in this repository. The script downloads it (about 350 MB) and checks its SHA-256.

| Character | Stock voicepacks | Treatment |
|---|---|---|
| Nan | bf_emma + bf_lily | tremor, breath, rasp, presence EQ; compression and saturation when she shouts |
| Announcer | bm_george + bm_lewis, doubled with bm_daniel | larger formants, synced doubles, sub octave, hall |
| Gnomezilla | am_fenrir + bm_lewis | growl, ringing-crockery resonators |
| Big Benjamin | bm_daniel, bm_george | comb filter and bell partials on E3 |
| The Moon | bm_george + am_santa | large formants, slow tremor, long dark hall |
| The Sun | bm_fable | hot distortion, heat-haze flanger |
| Heat Death | bm_lewis + bf_isabella + am_onyx | whisper, voice an octave down, reversed icy reverb |

## Regenerate

Needs Python 3.10+ and `ffmpeg` with libmp3lame.

```sh
python3 -m venv venv && venv/bin/pip install kokoro-onnx onnx soundfile numpy scipy
venv/bin/python tools/voices.py --models ~/.cache/maximum-nan-voices
```

Add `--only bark0,v_sun` to redo a few lines. The script also writes `src/core/voiceDurations.js`.

To measure the files on disk and check that they can be understood, install `sherpa-onnx`, unpack its `sherpa-onnx-whisper-base.en` model and run with `--check --asr <that folder>`.

The performance of every line (phonemes, pauses, pitch glides, energy) is the block of `say(...)` calls in `tools/voices.py`.
