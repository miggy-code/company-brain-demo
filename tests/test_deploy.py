"""The persona demo's deploy (06c), with every manual step simulated: the container's
entrypoint against a stand-in `brain`, and `deploy.sh plan`, which prints the commands the one
approved `apply` would run without running any of them."""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
ENTRYPOINT = ROOT / "deploy" / "backend" / "entrypoint.sh"
DEPLOY = ROOT / "deploy" / "deploy.sh"


@pytest.mark.skipif(shutil.which("gcloud") is None, reason="gcloud is not installed")
def test_cloud_build_context_contains_backend_web_but_not_frontend() -> None:
    result = subprocess.run(
        ["gcloud", "meta", "list-files-for-upload"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    files = set(result.stdout.splitlines())
    assert "src/brain/interfaces/web/app.py" in files
    assert not any(path.startswith("web/") for path in files)


def _entrypoint(tmp_path: Path, **env: str) -> subprocess.CompletedProcess[str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    fake = bin_dir / "brain"
    fake.write_text('#!/bin/sh\nprintf "%s\\n" "$@"\n', encoding="utf-8")
    fake.chmod(0o755)
    base = {"PATH": f"{bin_dir}:/usr/bin:/bin"}
    return subprocess.run(
        ["sh", str(ENTRYPOINT)], env={**base, **env}, capture_output=True, text=True, check=False
    )


def test_the_entrypoint_starts_brain_web_from_the_hosts_settings(tmp_path: Path) -> None:
    done = _entrypoint(
        tmp_path,
        BRAIN_ALLOW_ORIGIN="https://casa-prado-brain.vercel.app",
        BRAIN_DATABASE_URL="postgresql://u:p@host/postgres",
        PORT="9090",
    )

    assert done.returncode == 0, done.stderr
    args = done.stdout.split()
    assert args[:2] == ["web", "casa-prado"]
    pairs = dict(zip(args[2::2], args[3::2], strict=True))
    assert pairs == {
        "--host": "0.0.0.0",
        "--port": "9090",
        "--allow-origin": "https://casa-prado-brain.vercel.app",
        "--trusted-proxies": "1",
        "--day-usd": "1.00",
        "--model": "mock",
        "--data-dir": "/data",
    }


def test_a_live_model_reads_its_keys_from_the_mounted_file(tmp_path: Path) -> None:
    base = {
        "BRAIN_ALLOW_ORIGIN": "https://x.vercel.app",
        "BRAIN_DATABASE_URL": "postgresql://u:p@host/postgres",
        "BRAIN_MODEL": "live",
    }

    missing = _entrypoint(tmp_path, **base)
    mounted = _entrypoint(tmp_path, **base, BRAIN_KEYS_FILE="/secrets/keys/keys.json")

    assert missing.returncode != 0 and "BRAIN_KEYS_FILE" in missing.stderr
    assert mounted.stdout.split()[-2:] == ["--keys-file", "/secrets/keys/keys.json"]


@pytest.mark.parametrize("unset", ["BRAIN_ALLOW_ORIGIN", "BRAIN_DATABASE_URL"])
def test_the_entrypoint_refuses_to_start_without_its_settings(tmp_path: Path, unset: str) -> None:
    env = {"BRAIN_ALLOW_ORIGIN": "https://x.vercel.app", "BRAIN_DATABASE_URL": "postgresql://x"}
    del env[unset]

    done = _entrypoint(tmp_path, **env)

    assert done.returncode != 0 and unset in done.stderr


def _settings(tmp_path: Path, **overrides: str) -> Path:
    url_file = tmp_path / "database-url"
    url_file.write_text("postgresql://owner:s3cret-password@ep-x.neon.tech/postgres", "utf-8")
    keys = tmp_path / "keys.json"
    keys.write_text('{"deepseek": "sk-not-a-real-key"}', "utf-8")
    settings = {
        "GCP_PROJECT": "demo-project",
        "GCP_REGION": "us-central1",
        "SERVICE": "brain-web",
        "REPOSITORY": "brain",
        "VERCEL_PROJECT": "casa-prado-brain",
        "DATABASE_URL_FILE": str(url_file),
        "BRAIN_MODEL": "mock",
        "KEYS_FILE": "",
        "BRAIN_DAY_USD": "1.00",
        **overrides,
    }
    env_file = tmp_path / "deploy.env"
    env_file.write_text("".join(f"{k}={v}\n" for k, v in settings.items()), "utf-8")
    return env_file


def _plan(env_file: Path, path: str | None = None) -> subprocess.CompletedProcess[str]:
    env = {**os.environ, "DEPLOY_ENV": str(env_file)}
    if path is not None:
        env["PATH"] = path
    return subprocess.run(
        ["bash", str(DEPLOY), "plan"], env=env, capture_output=True, text=True, check=False
    )


def test_the_plan_runs_nothing_and_deploys_one_capped_instance_for_the_page(
    tmp_path: Path,
) -> None:
    done = _plan(_settings(tmp_path))

    assert done.returncode == 0, done.stderr
    plan = done.stdout
    assert "+ gcloud run deploy brain-web" in plan
    for flag in [
        "--max-instances 1",
        "--min-instances 0",
        "--allow-unauthenticated",
        "--set-secrets BRAIN_DATABASE_URL=brain-database-url:latest",
        "BRAIN_ALLOW_ORIGIN=https://casa-prado-brain.vercel.app",
        "BRAIN_TRUSTED_PROXIES=1",
        "BRAIN_MODEL=mock",
    ]:
        assert flag in plan, flag
    assert "brain-keys" not in plan
    assert "uv run brain index casa-prado --models bge" in plan
    # Secrets travel as files; their contents never reach a command line.
    assert "s3cret-password" not in plan


def test_a_live_plan_mounts_the_keys_file_and_never_prints_it(tmp_path: Path) -> None:
    keys = tmp_path / "keys.json"
    done = _plan(_settings(tmp_path, BRAIN_MODEL="live", KEYS_FILE=str(keys)))

    assert done.returncode == 0, done.stderr
    assert "/secrets/keys/keys.json=brain-keys:latest" in done.stdout
    assert "BRAIN_KEYS_FILE=/secrets/keys/keys.json" in done.stdout
    assert "sk-not-a-real-key" not in done.stdout


def test_a_live_plan_without_keys_is_refused(tmp_path: Path) -> None:
    done = _plan(_settings(tmp_path, BRAIN_MODEL="live"))

    assert done.returncode == 2 and "KEYS_FILE" in done.stderr


def test_the_plan_calls_no_cloud_tool(tmp_path: Path) -> None:
    calls = tmp_path / "calls"
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for tool in ["gcloud", "vercel", "uv", "docker"]:
        stand_in = bin_dir / tool
        stand_in.write_text(f'#!/bin/sh\necho {tool} >> "{calls}"\n', encoding="utf-8")
        stand_in.chmod(0o755)

    done = _plan(_settings(tmp_path), path=f"{bin_dir}:{os.environ['PATH']}")

    assert done.returncode == 0, done.stderr
    assert not calls.exists()
