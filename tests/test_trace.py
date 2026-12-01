"""Where a question's time goes: the trace recorder and the CPU quota the models fit to."""

from pathlib import Path

import pytest

from brain.ingest.embedding import cpu_quota
from brain.trace import recording, span


def test_spans_record_only_inside_recording() -> None:
    with span("outside"):
        pass
    with recording() as steps:
        with span("embed"):
            pass
        for _ in range(3):
            with span("decide"):
                pass
        with span("embed"):
            pass
    assert [(s.name, s.calls) for s in steps] == [("embed", 2), ("decide", 3)]
    assert all(s.ms >= 0 for s in steps)


def test_a_failing_step_is_still_recorded() -> None:
    with pytest.raises(RuntimeError), recording() as steps, span("model"):
        raise RuntimeError
    assert [s.name for s in steps] == ["model"]


@pytest.mark.parametrize(
    ("cpu_max", "expected"),
    [
        ("200000 100000\n", 2),  # Cloud Run --cpu 2
        ("150000 100000\n", 2),  # a fraction rounds up
        ("50000 100000\n", 1),
        ("max 100000\n", None),  # no limit: torch's own count stands
        ("garbage", None),
    ],
)
def test_the_cpu_quota_comes_from_the_cgroup(
    tmp_path: Path, cpu_max: str, expected: int | None
) -> None:
    path = tmp_path / "cpu.max"
    path.write_text(cpu_max)
    assert cpu_quota(path) == expected


def test_no_cgroup_file_means_no_quota(tmp_path: Path) -> None:
    assert cpu_quota(tmp_path / "missing") is None
