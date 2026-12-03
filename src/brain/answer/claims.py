"""Claim-to-source checks: whether a cited sentence's figures are in the row it cites.

Citation enforcement (`compose`) guarantees every sentence cites a source the asker may see;
it does not say the sentence matches that source. Here a sentence's figures become
assertions, each a value with a role: a unit's `price`, a reservation `deposit`, a
`deadline`, or the day it was `reserved_on`. One decision (`_bind`) ties each assertion to
one cited row or passage whose field has the same role, about the same unit, and everything
shown (each check, the verdict, the highlighted cell, the source revision) is read off that
decision. Nothing else grants a match:

- a role comes from a row's column header, or from a cue word in the same clause of prose
  ("vence", "precio", "separación de"); a figure with no role is not checked;
- a document's update date is its revision, never a business date;
- a deposit of USD 3,000 does not verify a price of USD 3,000, and a parking row's price
  does not verify unit 502's, whatever order the sentence cites them in.

Per sentence: `verified` (every assertion matched), `stale` (matched, but a newer version of
a matched document was among the kept chunks), `partial` (some matched, the rest could not be
checked), `mismatch` (a source about the same unit holds a different value for the role, or
the only cited row is another unit's), or `unchecked` (nothing could be checked, or the
sentence names several units). A citation alone is never shown as verification.

It reads only the kept hits (all within the audience's ceiling), the same rule as the
disagreement note, and changes nothing in the answer. Not part of the answer fingerprint.
"""

import hashlib
import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Literal

from pydantic import BaseModel, ConfigDict

from brain.answer.compose import Answer
from brain.search.query import Hit

ClaimKind = Literal["price", "reservation", "other"]
ClaimStatus = Literal["verified", "stale", "partial", "mismatch", "unchecked"]
FieldName = Literal["unit", "amount", "currency", "date"]
Role = Literal["price", "deposit", "deadline", "reserved_on"]
Result = Literal["match", "differs", "unchecked"]


class _Out(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")


class FieldCheck(_Out):
    field: FieldName
    # The role the figure was checked in; None for the unit.
    role: Role | None
    # As the sentence states it: "502", "189500.00", "USD", "2026-11-25", or "--11-25"
    # (ISO 8601) for a date stated without its year; "" for a unit the sentence does not name.
    stated: str
    # What the assessed chunk holds for this field in this role, when it holds one.
    found: str | None
    result: Result
    # The chunk the check was decided against, and its column for a row.
    chunk_id: str | None
    cell: str | None


class NewerVersion(_Out):
    """The newest version of the evidence's document among the kept chunks."""

    item_id: str
    title: str
    updated: date


class ClaimEvidence(_Out):
    """A row or passage a claim was decided against, as it was when decided."""

    chunk_id: str
    item_id: str
    title: str
    location: str
    # The content's hash when assessed: the evidence viewer shows the source only while it
    # still holds exactly this content.
    revision: str
    # The document's last update (its version date; never compared with a stated date).
    updated: date
    series: str | None
    newer: NewerVersion | None


class Claim(_Out):
    # Index into the answer's sentences.
    sentence: int
    kind: ClaimKind
    status: ClaimStatus
    checks: list[FieldCheck]
    evidence: list[ClaimEvidence]


def revision_of(text: str) -> str:
    """A chunk's content revision, as the evidence viewer asks for it."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# Values


@dataclass(frozen=True)
class _Day:
    year: int | None
    month: int
    day: int

    def text(self) -> str:
        return (
            f"{self.year:04d}-{self.month:02d}-{self.day:02d}"
            if self.year is not None
            else f"--{self.month:02d}-{self.day:02d}"
        )

    def same(self, other: "_Day") -> bool:
        same_day = (self.month, self.day) == (other.month, other.day)
        return same_day and (self.year is None or other.year is None or self.year == other.year)


@dataclass(frozen=True)
class _Amount:
    currency: str | None
    value: Decimal

    def text(self) -> str:
        return f"{self.value:.2f}"


_AMOUNT_ROLES: frozenset[Role] = frozenset({"price", "deposit"})


@dataclass(frozen=True)
class _Figure:
    """A value in a role: stated by a sentence, or held by a source (with its row cell)."""

    role: Role
    value: _Amount | _Day
    cell: str | None = None


@dataclass(frozen=True)
class _Source:
    hit: Hit
    # Units the chunk is about. `named` when a row's unit column names it, so a different
    # unit is a different row rather than a passage that does not say.
    units: frozenset[str]
    named: bool
    figures: tuple[_Figure, ...]


# Reading text

_MONTHS = {
    name: n
    for names in (
        "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre",
        "january february march april may june july august september october november december",
    )
    for n, name in enumerate(names.split(), 1)
} | {"setiembre": 9}
_MONTH = "|".join(sorted(_MONTHS, key=len, reverse=True))
_ISO = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
_DAY_MONTH = re.compile(rf"\b(\d{{1,2}}) (?:de )?({_MONTH})(?:,? (?:de |del )?(\d{{4}}))?\b", re.I)
_MONTH_DAY = re.compile(rf"\b({_MONTH}) (\d{{1,2}})(?:st|nd|rd|th)?(?:,? (\d{{4}}))?\b", re.I)

_NUM = r"\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?"
_CURRENCY_BEFORE = re.compile(
    rf"(?<![A-Za-z])(US\$|U\$S|USD|PEN|S/\.?|\$)\s*:?\s*({_NUM})(?![\d])", re.I
)
_CURRENCY_AFTER = re.compile(rf"(?<![\d.,])({_NUM})\s*(USD|PEN|d[oó]lares|dollars|soles)\b", re.I)
_SYMBOLS = {"US$": "USD", "U$S": "USD", "USD": "USD", "$": "USD", "PEN": "PEN"}
_WORDS = {"dolares": "USD", "dólares": "USD", "dollars": "USD", "soles": "PEN"}
_HEADER_CURRENCY = re.compile(r"\b(USD|PEN)\b|S/")

# A unit or property number: 3 or 4 digits standing alone, not a year, an area or a count.
_UNIT = re.compile(r"(?<![\d.,/:-])(\d{3,4})(?![\d.,]\d|\d|\s*(?:m²|m2|%|°|º))")
_UNIT_COLUMN = re.compile(r"^(unidad|unit|c[oó]digo|code|departamento|dpto\.?|apartment)$", re.I)
_ROW_CELL = re.compile(r"^\s*([^:;]{1,60}):\s*(.*?)\s*$")
_CANARY = re.compile(r"\n?Canary: AGCANARY-[0-9A-F]{12}")
# A message chunk opens with "Sender (2026-11-10): ": when it was sent, not a business date.
_MESSAGE_HEADER = re.compile(r"^[^\n]{1,200}? \(\d{4}-\d{2}-\d{2}\): ")


def _clean(text: str) -> str:
    return _MESSAGE_HEADER.sub("", _CANARY.sub("", text).strip(), count=1)


# Clauses end at a sentence mark followed by space, or a semicolon (not "189.500").
_CLAUSE = re.compile(r"(?<=[.;!?])\s+|;")

# Cue words, by role. Prose gives a figure the role of the nearest cue in its clause, before
# it if there is one, else after it.
_AMOUNT_CUES: dict[Role, re.Pattern[str]] = {
    "price": re.compile(r"\b(precios?|prices?|priced|cuesta|cuestan|costs?|vale|valor)\b", re.I),
    "deposit": re.compile(
        r"\b(separaci[oó]n|separar|separ[oó]|reserva(?:tion)?|deposit|down payment|arras)\b",
        re.I,
    ),
}
_DATE_CUES: dict[Role, re.Pattern[str]] = {
    "deadline": re.compile(
        r"\b(vence|vencen|vencimiento|plazo|hasta|antes del?|deadline|due|until|expires?)\b",
        re.I,
    ),
    "reserved_on": re.compile(
        r"\b(recibid[ao]s?|pagad[ao]s?|transferid[ao]|separ[oó] el|received|paid|reserved on)\b",
        re.I,
    ),
}


def _decimal(raw: str) -> Decimal | None:
    """A figure as written in Spanish or English: "189,500", "189.500", "2,800.50"."""
    text = raw.strip()
    if "," in text and "." in text:
        decimal_mark = "," if text.rfind(",") > text.rfind(".") else "."
        thousands = "." if decimal_mark == "," else ","
        text = text.replace(thousands, "").replace(decimal_mark, ".")
    elif "," in text or "." in text:
        mark = "," if "," in text else "."
        groups = text.split(mark)
        thousands_only = all(len(g) == 3 for g in groups[1:])
        text = "".join(groups) if thousands_only else text.replace(",", ".")
    try:
        return Decimal(text)
    except InvalidOperation:
        return None


Span = tuple[int, int]


def _amounts(text: str) -> list[tuple[Span, _Amount]]:
    found: list[tuple[Span, _Amount]] = []
    for match in _CURRENCY_BEFORE.finditer(text):
        symbol = match.group(1).upper().rstrip(".")
        value = _decimal(match.group(2))
        if value is not None:
            currency = "PEN" if symbol.startswith("S/") else _SYMBOLS.get(symbol)
            found.append((match.span(), _Amount(currency, value)))
    for match in _CURRENCY_AFTER.finditer(text):
        word = match.group(2)
        value = _decimal(match.group(1))
        if value is not None:
            currency = _SYMBOLS.get(word.upper()) or _WORDS.get(word.lower())
            found.append((match.span(), _Amount(currency, value)))
    return found


def _days(text: str) -> list[tuple[Span, _Day]]:
    found: list[tuple[Span, _Day]] = []
    for match in _ISO.finditer(text):
        found.append((match.span(), _Day(*(int(g) for g in match.groups()))))
    for match in _DAY_MONTH.finditer(text):
        year = int(match.group(3)) if match.group(3) else None
        found.append(
            (match.span(), _Day(year, _MONTHS[match.group(2).lower()], int(match.group(1))))
        )
    for match in _MONTH_DAY.finditer(text):
        year = int(match.group(3)) if match.group(3) else None
        found.append(
            (match.span(), _Day(year, _MONTHS[match.group(1).lower()], int(match.group(2))))
        )
    return [(s, d) for s, d in found if 1 <= d.month <= 12 and 1 <= d.day <= 31]


def _blank(text: str, spans: Sequence[Span]) -> str:
    chars = list(text)
    for start, end in spans:
        chars[start:end] = " " * (end - start)
    return "".join(chars)


def _units(text: str) -> set[str]:
    """Unit numbers in prose, once amounts and dates are taken out of it."""
    spans = [s for s, _ in _amounts(text)] + [s for s, _ in _days(text)]
    rest = _blank(text, spans)
    return {m.group(1) for m in _UNIT.finditer(rest) if not 1900 <= int(m.group(1)) <= 2099}


def _cue(clause: str, span: Span, cues: dict[Role, re.Pattern[str]]) -> Role | None:
    """The role of the nearest cue before `span` in the clause, else the nearest after it."""
    before: tuple[int, Role] | None = None
    after: tuple[int, Role] | None = None
    for role, pattern in cues.items():
        for match in pattern.finditer(clause):
            if match.end() <= span[0] and (before is None or match.end() > before[0]):
                before = (match.end(), role)
            elif match.start() >= span[1] and (after is None or match.start() < after[0]):
                after = (match.start(), role)
    chosen = before or after
    return chosen[1] if chosen else None


def _prose_figures(text: str) -> list[_Figure]:
    figures: list[_Figure] = []
    for clause in _CLAUSE.split(" ".join(text.split())):
        amounts = _amounts(clause)
        taken = [s for s, _ in amounts]
        for span, amount in amounts:
            role = _cue(clause, span, _AMOUNT_CUES)
            if role is not None:
                figures.append(_Figure(role, amount))
        for span, day in _days(_blank(clause, taken)):
            role = _cue(clause, span, _DATE_CUES)
            if role is not None:
                figures.append(_Figure(role, day))
    return figures


def _cells(text: str) -> list[tuple[str, str]] | None:
    """A sheet row's "Column: value; Column: value" cells, or None for prose."""
    parts = text.split("; ")
    if len(parts) < 2:
        return None
    cells = []
    for part in parts:
        match = _ROW_CELL.match(part)
        if match is None:
            return None
        cells.append((match.group(1).strip(), match.group(2).strip()))
    return cells


def _column_role(column: str, columns: Sequence[str]) -> Role | None:
    """A row's column's role, from its header. "Monto" is a deposit only in a row about
    reservations; any other header is not checked."""
    header = column.lower()
    if re.search(r"precio|price|valor", header):
        return "price"
    if re.search(r"vence|vencimiento|plazo|deadline|due", header):
        return "deadline"
    if re.search(r"fecha de (separaci|reserva)|reserved on", header):
        return "reserved_on"
    if re.search(r"separaci|reserva|deposit", header):
        return "deposit"
    reservations = any(re.search(r"separaci|reserv", c.lower()) for c in columns)
    if re.search(r"monto|amount", header) and reservations:
        return "deposit"
    return None


def _row(cells: Sequence[tuple[str, str]]) -> tuple[frozenset[str], list[_Figure]]:
    columns = [c for c, _ in cells]
    units: set[str] = set()
    figures: list[_Figure] = []
    for column, value in cells:
        if _UNIT_COLUMN.match(column):
            units.add(value.strip().upper())
            continue
        role = _column_role(column, columns)
        if role in _AMOUNT_ROLES:
            in_text = [a for _, a in _amounts(value)]
            header = _HEADER_CURRENCY.search(column)
            if not in_text and header is not None and re.fullmatch(_NUM, value.strip()):
                number = _decimal(value)
                currency = "PEN" if header.group(0) == "S/" else header.group(1)
                in_text = [_Amount(currency, number)] if number is not None else []
            figures += [_Figure(role, a, column) for a in in_text]
        elif role is not None:
            figures += [_Figure(role, d, column) for _, d in _days(value)]
    return frozenset(units), figures


def _source(hit: Hit) -> _Source:
    """A cited chunk's figures. A row is about the unit in its unit column; a passage about
    the units its text or its item's title names ("Deal: Mirador del Parque 502")."""
    clean = _clean(hit.text)
    cells = _cells(clean)
    if cells is not None:
        units, figures = _row(cells)
        return _Source(hit, units, bool(units), tuple(figures))
    units_named = frozenset(_units(clean) | _units(hit.item_title))
    return _Source(hit, units_named, False, tuple(_prose_figures(clean)))


def _stated(text: str) -> tuple[frozenset[str], list[_Figure]]:
    """What a sentence asserts: its units and its figures in their roles. A quoted row (the
    mock model quotes rows whole) reads as a row."""
    clean = _clean(text)
    cells = _cells(clean)
    if cells is not None:
        return _row(cells)
    return frozenset(_units(clean)), _prose_figures(clean)


# The decision


@dataclass(frozen=True)
class _Binding:
    """One assertion's decision: the source it was decided against (None: no cited source
    holds its role about its unit) and that source's figure in the same role."""

    stated: _Figure
    result: Result
    source: _Source | None
    held: _Figure | None


def _equal(stated: _Figure, held: _Figure) -> bool:
    if isinstance(stated.value, _Day) and isinstance(held.value, _Day):
        return stated.value.same(held.value)
    if isinstance(stated.value, _Amount) and isinstance(held.value, _Amount):
        same_value = stated.value.value == held.value.value
        currency = stated.value.currency
        return same_value and (currency is None or currency == held.value.currency)
    return False


def _bind(stated: _Figure, about: Sequence[_Source], unit_stated: bool) -> _Binding:
    """Tie one assertion to one source: a source about the stated unit holding the same value
    in the same role matches. Otherwise, with a unit stated, a source about it holding the
    role with another value differs. Anything else is unchecked. `about` is in a fixed order
    (by chunk id), so the citation order cannot change the decision."""
    for source in about:
        for held in source.figures:
            if held.role == stated.role and _equal(stated, held):
                return _Binding(stated, "match", source, held)
    if unit_stated:
        for source in about:
            for held in source.figures:
                if held.role == stated.role:
                    return _Binding(stated, "differs", source, held)
    return _Binding(stated, "unchecked", None, None)


def _checks(binding: _Binding) -> list[FieldCheck]:
    stated, held, source = binding.stated, binding.held, binding.source
    chunk = source.hit.chunk_id if source else None
    cell = held.cell if held else None
    if isinstance(stated.value, _Day):
        found = held.value.text() if held else None
        return [
            FieldCheck(
                field="date",
                role=stated.role,
                stated=stated.value.text(),
                found=found,
                result=binding.result,
                chunk_id=chunk,
                cell=cell,
            )
        ]
    held_amount = held.value if held and isinstance(held.value, _Amount) else None
    if held_amount is None or binding.result != "differs":
        value_result, currency_result = binding.result, binding.result
    else:
        value_result = "match" if held_amount.value == stated.value.value else "differs"
        same_currency = stated.value.currency == held_amount.currency
        currency_result = "match" if same_currency else "differs"
    checks = [
        FieldCheck(
            field="amount",
            role=stated.role,
            stated=stated.value.text(),
            found=held_amount.text() if held_amount else None,
            result=value_result,
            chunk_id=chunk,
            cell=cell,
        )
    ]
    if stated.value.currency is not None:
        found_currency = held_amount.currency if held_amount else None
        checks.append(
            FieldCheck(
                field="currency",
                role=stated.role,
                stated=stated.value.currency,
                found=found_currency,
                result=currency_result,
                chunk_id=chunk,
                cell=cell,
            )
        )
    return checks


def _newer(hit: Hit, kept: Sequence[Hit]) -> NewerVersion | None:
    if hit.series is None:
        return None
    versions = [h for h in kept if h.series == hit.series]
    if not versions:
        return None
    newest = max(versions, key=lambda h: (h.updated, h.item_id))
    if newest.item_id == hit.item_id or newest.updated <= hit.updated:
        return None
    return NewerVersion(item_id=newest.item_id, title=newest.item_title, updated=newest.updated)


def _evidence(hit: Hit, kept: Sequence[Hit]) -> ClaimEvidence:
    return ClaimEvidence(
        chunk_id=hit.chunk_id,
        item_id=hit.item_id,
        title=hit.item_title,
        location=f"{hit.item_location} / {hit.location}",
        revision=revision_of(hit.text),
        updated=hit.updated,
        series=hit.series,
        newer=_newer(hit, kept),
    )


def _kind(figures: Sequence[_Figure]) -> ClaimKind:
    roles = {f.role for f in figures}
    if "price" in roles:
        return "price"
    return "reservation" if roles else "other"


def check_sentence(index: int, text: str, cited: Sequence[Hit], kept: Sequence[Hit]) -> Claim:
    """One sentence against the chunks it cites, with `kept` (every chunk the model was
    given) only to name newer versions."""
    units, figures = _stated(text)
    kind = _kind(figures)
    sources = sorted((_source(h) for h in cited), key=lambda s: s.hit.chunk_id)

    def only_cited(status: ClaimStatus = "unchecked") -> Claim:
        return Claim(
            sentence=index,
            kind=kind,
            status=status,
            checks=[],
            evidence=[_evidence(h, kept) for h in cited],
        )

    # Several units in one sentence: which figure belongs to which is not read. Unchecked.
    if not figures or not sources or len(units) > 1:
        return only_cited()
    unit = next(iter(units), None)
    about = [s for s in sources if unit is None or unit in s.units]
    other_rows = [s for s in sources if s.named and unit is not None and unit not in s.units]

    checks: list[FieldCheck] = []
    bindings = [_bind(f, about, unit is not None) for f in figures]
    decided = [b.source for b in bindings if b.source is not None]
    if unit is not None:
        if decided:
            checks.append(
                FieldCheck(
                    field="unit",
                    role=None,
                    stated=unit,
                    found=unit,
                    result="match",
                    chunk_id=decided[0].hit.chunk_id,
                    cell=_unit_cell(decided[0]),
                )
            )
        elif not about and other_rows:
            # The only rows cited are other units' (a parking space's, another flat's).
            row = other_rows[0]
            checks.append(
                FieldCheck(
                    field="unit",
                    role=None,
                    stated=unit,
                    found=sorted(row.units)[0],
                    result="differs",
                    chunk_id=row.hit.chunk_id,
                    cell=_unit_cell(row),
                )
            )
    else:
        # No unit in the sentence: a figure may be in some cited row, but whose it is was never
        # checked (another flat's price, another client's deposit). Never verified.
        checks.append(
            FieldCheck(
                field="unit",
                role=None,
                stated="",
                found=None,
                result="unchecked",
                chunk_id=None,
                cell=None,
            )
        )
    for binding in bindings:
        checks.extend(_checks(binding))

    results = {c.result for c in checks}
    if "differs" in results:
        status: ClaimStatus = "mismatch"
    elif results == {"match"}:
        newer = any(_newer(s.hit, kept) for s in decided)
        status = "stale" if newer else "verified"
    elif "match" in results:
        status = "partial"
    else:
        status = "unchecked"
    shown = list(dict.fromkeys(c.chunk_id for c in checks if c.chunk_id))
    by_id = {h.chunk_id: h for h in cited}
    evidence = [_evidence(by_id[c], kept) for c in shown] or [_evidence(h, kept) for h in cited]
    return Claim(sentence=index, kind=kind, status=status, checks=checks, evidence=evidence)


def _unit_cell(source: _Source) -> str | None:
    if not source.named:
        return None
    cells = _cells(_clean(source.hit.text)) or []
    return next((c for c, _ in cells if _UNIT_COLUMN.match(c)), None)


def check_claims(answer: Answer, kept: Sequence[Hit]) -> list[Claim]:
    """A claim per sentence of `answer`, checked against the kept hits it cites."""
    if answer.not_found:
        return []
    by_chunk = {h.chunk_id: h for h in kept}
    return [
        check_sentence(
            n, sentence.text, [by_chunk[c] for c in sentence.chunk_ids if c in by_chunk], kept
        )
        for n, sentence in enumerate(answer.sentences)
    ]
