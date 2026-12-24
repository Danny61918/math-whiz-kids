"""Makes public/voice/{zh,en}/<id>.mp3 for every sentence in src/data/kinderPlay.ts. Everything runs on this computer.

Chinese: PrimeTTS (Apache-2.0, Taiwan Mandarin). English: Kokoro (Apache-2.0). Both come with the local `twtts` tool.
Only new or changed sentences are made; recordings that are no longer used are removed.

  node -e "import('./src/data/kinderPlay.ts').then(m => console.log(JSON.stringify(m.allLines())))" > lines.json
  PYTHONUTF8=1 <twtts>/.venv/Scripts/python scripts/make_voice.py lines.json <twtts folder> [--readings | --redo zh/id,en/id | --redo zh]
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

lines = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
sys.path.insert(0, str(Path(sys.argv[2]) / "src"))
from twtts.engine import KokoroEngine, PrimeTTSEngine  # noqa: E402

out = Path(__file__).resolve().parents[1] / "public" / "voice"
# The voices differ a little every time, so a sentence that came out unclear can simply be made again.
redo = set(sys.argv[sys.argv.index("--redo") + 1].split(",")) if "--redo" in sys.argv else set()

ZH_SPEED, EN_SPEED = 0.88, 0.85  # slower than normal speech, for a six-year-old


def polish(x: np.ndarray, rate: int) -> np.ndarray:
    """Cuts the silence at both ends, evens the loudness and leaves a short pause."""
    loud = np.flatnonzero(np.abs(x) > 0.004)  # low, or soft first sounds such as ㄔ are cut off
    x = x[max(0, loud[0] - rate // 12): loud[-1] + rate // 8]
    x = x * (0.11 / max(1e-4, float(np.sqrt(np.mean(x**2)))))
    peak = float(np.abs(x).max())
    if peak > 0.95:
        x = x * (0.95 / peak)
    return np.concatenate([np.zeros(rate // 12), x, np.zeros(rate // 6)]).astype(np.float32)


def save(path: Path, x: np.ndarray, rate: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-", "-ar", "24000", "-b:a", "48k", "-map_metadata", "-1", str(path)]
    subprocess.run(cmd, input=polish(x, rate).tobytes(), check=True)


zh = PrimeTTSEngine()
if "--readings" in sys.argv:
    for line in lines:
        reading = zh.frontend._g2pw(line["zh"])[0]
        print(" ".join(f"{c}{r}" if r else c for c, r in zip(line["zh"], reading)))
    sys.exit()

en = KokoroEngine()
index = out / "lines.json"
made = json.loads(index.read_text(encoding="utf-8")) if index.exists() else {}
count = 0
for line in lines:
    old = made.get(line["id"], {})
    for lang in ("zh", "en"):
        path = out / lang / f"{line['id']}.mp3"
        if path.exists() and old.get(lang) == line[lang] and not redo & {lang, f"{lang}/{line['id']}"}:
            continue
        engine, voice, speed = (zh, "xinran", ZH_SPEED) if lang == "zh" else (en, "af_maple", EN_SPEED)
        save(path, engine.synthesize(line[lang], voice, speed), engine.sample_rate)
        count += 1
    made[line["id"]] = {"zh": line["zh"], "en": line["en"]}
made = {line["id"]: made[line["id"]] for line in lines}
for path in out.glob("*/*.mp3"):
    if path.stem not in made:
        path.unlink()
index.write_text(json.dumps(made, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(count, "recordings made")
