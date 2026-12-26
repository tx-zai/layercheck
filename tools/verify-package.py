"""Rebuild the Mooncakes archive without the checkout or its generated files."""
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tempfile
from zipfile import ZipFile


def run(*args, cwd):
    print("+", *args, flush=True)
    subprocess.run(args, cwd=cwd, check=True)


def verify():
    root = Path(__file__).resolve().parents[1]
    # Use a fresh directory so an archive from a previous build cannot pass.
    with tempfile.TemporaryDirectory(prefix="layercheck-") as temp:
        target = Path(temp) / "out"
        run("moon", "package", "--target-dir", str(target), cwd=root)
        (archive,) = (target / "publish").glob("*.zip")
        dest = Path(temp) / "module"
        with ZipFile(archive) as z:
            names = set(z.namelist())
            if len(names) != len(z.infolist()):
                raise ValueError("duplicate archive entry")
            for name in names:
                path = PurePosixPath(name)
                if (path.is_absolute() or "\\" in name or ":" in name
                    or any(s.startswith(".") or s in {"local-data", "_build"}
                           for s in path.parts)):
                    raise ValueError("unexpected entry: " + name)
            # Only public, version-controlled inputs may enter a release.
            files = subprocess.check_output(
                ["git", "ls-files", "-z"], cwd=root
            ).decode("utf-8").split("\0")
            expected = {s for s in files if s and not s.startswith(".")}
            if names != expected:
                raise ValueError("unexpected or missing files: " + repr(sorted(names ^ expected)))
            for name in names:
                if z.read(name) != (root / name).read_bytes():
                    raise ValueError("archive differs from checkout: " + name)
            z.extractall(dest)
        print(f"Checked {len(names)} archived files", flush=True)
        run("moon", "check", "--deny-warn", cwd=dest)
        run("moon", "test", "--deny-warn", cwd=dest)
        run("moon", "run", "examples/demo", cwd=dest)
        run("moon", "build", "--release", "--target", "js", cwd=dest)
        run("node", "tools/viewer.mjs", cwd=dest)
        run("node", "--test", "tools/check.test.mjs", "tools/viewer.test.mjs", cwd=dest)
        out = root / "_build" / "verified"
        out.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(archive, out / archive.name)
        print("Ready:", out / archive.name, flush=True)


if __name__ == "__main__":
    verify()
