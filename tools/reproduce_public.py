"""Verify the published companion and run the unchanged canonical package."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PINNED = {
    "deposit/EPG_v1.2_Aria_Fani.pdf": "7ebabce55293622571706c62f4218ca77a09c5a6acd217775628bead443c98b6",
    "deposit/EPG_v1.2_Reproducibility_Public.zip": "635f95c8770d6eea62f0f94c68ec153e3e8d9dfd9bb0f70f347c24c0e45cab34",
}

def require(condition, message):
    if not condition:
        raise SystemExit(message)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def relative(name):
    require(isinstance(name, str) and bool(name) and "\\" not in name,
            "invalid path")
    path = PurePosixPath(name)
    require(not path.is_absolute() and ".." not in path.parts and path.as_posix() == name,
            "unsafe or noncanonical path: " + name)
    return path

def verify_manifest():
    manifest = json.loads((ROOT / "manifest.json").read_text())
    expected = {}
    for row in manifest["files"]:
        name = row["path"]
        path = ROOT / relative(name)
        require(name not in expected and name != "manifest.json", "duplicate manifest entry")
        require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(ROOT),
                "missing or unsafe file: " + name)
        require(path.stat().st_size == row["bytes"] and digest(path) == row["sha256"],
                "manifest mismatch: " + name)
        expected[name] = row["sha256"]
    actual = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*")
              if p.is_file() and ".git" not in p.relative_to(ROOT).parts
              and p.relative_to(ROOT).as_posix() != "manifest.json"}
    require(set(expected) == actual, "manifest inventory mismatch: " + repr(set(expected) ^ actual))
    for name, pin in PINNED.items():
        require(expected.get(name) == pin, "canonical publication changed: " + name)
    print(f"PASS {len(expected)} complete public file hashes and both canonical deposit pins", flush=True)

def run():
    verify_manifest()
    node = subprocess.check_output(["node", "--version"], text=True).strip()
    require(node.startswith("v24."), "expected Node.js 24, observed " + node)
    with tempfile.TemporaryDirectory(prefix="epg-public-") as folder:
        target = Path(folder)
        with zipfile.ZipFile(ROOT / "deposit/EPG_v1.2_Reproducibility_Public.zip") as archive:
            members = set()
            for member in archive.infolist():
                name = member.filename.rstrip("/")
                relative(name)
                kind = stat.S_IFMT(member.external_attr >> 16)
                require(kind in {0, stat.S_IFREG, stat.S_IFDIR} and name not in members,
                        "unsafe archive member: " + name)
                members.add(name)
            archive.extractall(target)
        env = os.environ.copy()
        formal = env.get("CHECK_LEAN", "0")
        require(formal in {"0", "1"}, "CHECK_LEAN must be 0 or 1")
        if formal == "1":
            require(bool(env.get("EPG_LEAN")), "formal checking requires EPG_LEAN")
        result = subprocess.run(["sh", "reproduce.sh"], cwd=target, env=env,
                                text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        print(result.stdout, end="")
        require(result.returncode == 0, "canonical reproduce.sh failed")
        for name, count in {"tests": 162, "pass": 162, "fail": 0,
                            "cancelled": 0, "skipped": 0, "todo": 0}.items():
            require(re.search(r"(?m)^ℹ " + name + r" " + str(count) + r"\s*$", result.stdout),
                    "missing exact test summary: " + name)
        require("PASS • 21 mixtures" in result.stdout, "independent reference absent")
        require(len(re.findall(r"(?m)^DETECTED ", result.stdout)) == 5,
                "expected five mutation detections")
        if formal == "1":
            require('("supplementary-pair-grid", 256, true)' in result.stdout,
                    "missing formal pair-grid proof result")
            require("Lean verification not rerun" not in result.stdout, "formal check skipped")
        print("PASS independent reproduction with formal checks" if formal == "1"
              else "PASS independent reproduction (formal job separate)")

if __name__ == "__main__":
    run()
