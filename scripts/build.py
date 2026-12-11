"""Copy VOTE_VIDEOS into docs/videos under neutral hashed names and write docs/clips.js.

The A/B mapping lives only in clips.js (and in each vote row), never in file names.
Run:  python3 scripts/build.py
"""
import hashlib, json, re, shutil, subprocess
from pathlib import Path

SRC = Path.home() / "Documents/Matiks/sfx_vote/VOTE_VIDEOS"
OUT = Path(__file__).resolve().parent.parent / "docs"
VID = OUT / "videos"
SECTIONS = {"01_matchmaking": "Matchmaking", "02_gameplay": "Gameplay",
            "03_results": "Results", "04_ui_navigation": "UI & Navigation"}
SALT = "matiks-sfx-vote-1"
EXCLUDE = {"G9", "G8", "G3", "R3", "U1", "U2", "U3", "U4", "U5", "U6"}
LISTEN_SRC = {"R2": "B", "G7": "B"}  # which source version a listen-only clip shows (default A)
SWAP = {"G2"}  # A and B source files exchanged for these clips
LISTEN_ONLY = {"R2", "G7"}  # shown with version A only, no vote  # clips left off the site


def tag(clip, ver):
    return hashlib.sha1(f"{SALT}:{clip}:{ver}".encode()).hexdigest()[:10]

def place(src, dst):
    if src.suffix == ".mov":  # browser-safe copy: keep picture, AAC audio
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-c:v", "copy",
                        "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", str(dst)], check=True)
    else:
        shutil.copy2(src, dst)

def main():
    if VID.exists(): shutil.rmtree(VID)
    VID.mkdir(parents=True)
    clips = []
    for sec_dir, sec in SECTIONS.items():
        files = sorted((SRC / sec_dir).glob("*__[AB].*"))
        ids = sorted({re.match(r"(.+)__[AB]\.", f.name).group(1) for f in files})
        for cid in ids:
            if cid.split("_")[0] in EXCLUDE: continue
            entry = {"id": cid.split("_")[0], "title": cid.split("_", 1)[1].replace("_", " ").title(),
                     "section": sec, "files": {}}
            lo = cid.split("_")[0] in LISTEN_ONLY
            if lo: entry["listen_only"] = True
            for ver in ("A" if lo else "AB"):
                sv = {"A": "B", "B": "A"}[ver] if cid.split("_")[0] in SWAP else ver
                if lo: sv = LISTEN_SRC.get(cid.split("_")[0], "A")
                src = next(f for f in files if f.name.startswith(f"{cid}__{sv}."))
                name = f"{tag(cid, ver)}.mp4"
                place(src, VID / name)
                entry["files"][ver] = f"videos/{name}"
            clips.append(entry)
    order = {s: i for i, s in enumerate(SECTIONS.values())}
    clips.sort(key=lambda c: (order[c["section"]], c["id"][0], int(re.sub(r"\D", "", c["id"]) or 0)))
    (OUT / "clips.js").write_text("window.CLIPS = " + json.dumps(clips, indent=1) + ";\n")
    print(len(clips), "clips,", len(list(VID.glob('*.mp4'))), "videos,",
          sum(f.stat().st_size for f in VID.iterdir()) // 2**20, "MB")

main()
