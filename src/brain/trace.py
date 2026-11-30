"""Where a question's time goes: named steps, timed, for whoever asked to record them.

`span(name)` times a block. It records only inside `recording()`, on the same thread, so code
that is not being traced pays one context lookup. Steps with the same name add up (the
per-result decisions, the audit writes), and keep the order they first ran in.

A step carries a fixed name, a duration and how many times it ran: never a query, an item,
a text or a count of results, so a trace says nothing an answer's own timing does not.
"""

import time
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass


@dataclass(frozen=True)
class Step:
    name: str
    ms: float
    calls: int


class _Recorder:
    def __init__(self) -> None:
        self._ms: dict[str, float] = {}
        self._calls: dict[str, int] = {}

    def add(self, name: str, ms: float) -> None:
        self._ms[name] = self._ms.get(name, 0.0) + ms
        self._calls[name] = self._calls.get(name, 0) + 1

    def steps(self) -> list[Step]:
        return [Step(name, ms, self._calls[name]) for name, ms in self._ms.items()]


_current: ContextVar[_Recorder | None] = ContextVar("brain_trace", default=None)


@contextmanager
def recording() -> Iterator[list[Step]]:
    """Record the steps run inside the block; the list is filled when the block ends,
    however it ends."""
    recorder = _Recorder()
    token = _current.set(recorder)
    out: list[Step] = []
    try:
        yield out
    finally:
        _current.reset(token)
        out.extend(recorder.steps())


@contextmanager
def span(name: str) -> Iterator[None]:
    recorder = _current.get()
    if recorder is None:
        yield
        return
    started = time.perf_counter()
    try:
        yield
    finally:
        recorder.add(name, (time.perf_counter() - started) * 1000)
