"""Claim-to-source checks on Casa Prado's unit 502. Each stated figure is bound to one cited
row or passage holding it in the same role (price, deposit, deadline, reserved on) about the
same unit, and every check, the verdict and the evidence come from that binding. Built from
the fixtures' own chunks, so the rows are the real ones."""

from datetime import date

import pytest
from tests.conftest import CASA_PRADO

from brain.answer.claims import Claim, FieldCheck, check_claims, check_sentence, revision_of
from brain.answer.compose import Answer, Sentence
from brain.ingest.items import Item, chunk_item, load_items
from brain.search.query import Hit

ITEMS = {item.id: item for item in load_items(CASA_PRADO / "items")}
PRICE_LIST = "cp-drive-mirador-price-list"
PRICE_LIST_V1 = "cp-drive-mirador-price-list-v1"
PARKING = "cp-drive-mirador-parking-prices"
SEPARATIONS = "cp-drive-mirador-separations"
DEAL = "cp-hubspot-deal-mirador-502"
EMAIL = "cp-gmail-ventas-separation-502"


def hit(item_id: str, ordinal: int) -> Hit:
    item: Item = ITEMS[item_id]
    chunk = chunk_item(item)[ordinal - 1]
    return Hit(
        chunk_id=chunk.id,
        item_id=item.id,
        item_title=item.title,
        source=item.source,
        kind=item.kind,
        item_location=item.location,
        updated=item.updated,
        label=item.label,
        tags=tuple(sorted(item.tags)),
        acl=tuple(sorted(item.acl)),
        location=chunk.location,
        text=chunk.text,
        series=item.series,
        keyword_rank=None,
        vector_rank=None,
        fused=0.0,
        rerank=0.0,
    )


# The 502 rows and passages. Row 3 of both price lists is unit 502.
ROW_502 = hit(PRICE_LIST, 3)
ROW_502_V1 = hit(PRICE_LIST_V1, 3)
ROW_803 = hit(PRICE_LIST, 5)
PARKING_E01 = hit(PARKING, 1)
SEPARATION_502 = hit(SEPARATIONS, 2)
SEPARATION_305 = hit(SEPARATIONS, 1)
DEAL_502 = hit(DEAL, 1)
EMAIL_DEADLINE = hit(EMAIL, 2)
KEPT = [ROW_502, ROW_502_V1, ROW_803, PARKING_E01, SEPARATION_502, SEPARATION_305, DEAL_502]


Check = tuple[str | None, str, str | None, str, str | None]


def checks(claim_checks: list[FieldCheck]) -> list[Check]:
    """(role, stated, found, result, cell) per check, field by field, in order."""
    return [(c.role, c.stated, c.found, c.result, c.cell) for c in claim_checks]


def by_field(claim: Claim) -> dict[str, Check]:
    return {
        f"{c.field}:{c.role}": (c.role, c.stated, c.found, c.result, c.cell) for c in claim.checks
    }


def test_the_rows_are_the_ones_the_fixtures_hold() -> None:
    assert ROW_502.text.startswith("Unidad: 502;") and "189,500" in ROW_502.text
    assert ROW_502_V1.text.startswith("Unidad: 502;") and "182,000" in ROW_502_V1.text
    assert PARKING_E01.text.startswith("Código: E-01;") and "14,000" in PARKING_E01.text
    assert SEPARATION_502.text.startswith("Unidad: 502;") and "2026-11-25" in SEPARATION_502.text
    # The deal and the register were last updated on 18 November, a date no deadline holds.
    assert DEAL_502.updated == SEPARATION_502.updated == date(2026, 11, 18)


# Verified: one row, the same role


def test_a_price_in_its_own_row_is_verified_from_that_row() -> None:
    claim = check_sentence(
        0, "El departamento 502 tiene un precio de lista de USD 189,500.", [ROW_502], KEPT
    )

    assert (claim.kind, claim.status) == ("price", "verified")
    assert by_field(claim) == {
        "unit:None": (None, "502", "502", "match", "Unidad"),
        "amount:price": ("price", "189500.00", "189500.00", "match", "Precio lista USD"),
        "currency:price": ("price", "USD", "USD", "match", "Precio lista USD"),
    }
    assert {c.chunk_id for c in claim.checks} == {ROW_502.chunk_id}
    (evidence,) = claim.evidence
    assert evidence.chunk_id == ROW_502.chunk_id
    assert evidence.location == "Drive / Ventas / Mirador del Parque / row 3"
    assert evidence.revision == revision_of(ROW_502.text)
    assert evidence.updated == date(2026, 10, 1) and evidence.newer is None


def test_english_and_spanish_number_styles_read_the_same() -> None:
    english = check_sentence(0, "Unit 502 is priced at US$189,500.00.", [ROW_502], KEPT)
    spanish = check_sentence(0, "El 502 cuesta 189.500 dólares.", [ROW_502], KEPT)

    assert english.status == spanish.status == "verified"


def test_a_deposit_and_its_day_are_verified_from_the_register_row() -> None:
    claim = check_sentence(
        0,
        "La separación del 502 fue de USD 3,000, recibida el 10 de noviembre.",
        [SEPARATION_502],
        KEPT,
    )

    assert (claim.kind, claim.status) == ("reservation", "verified")
    assert by_field(claim)["amount:deposit"] == (
        "deposit",
        "3000.00",
        "3000.00",
        "match",
        "Monto USD",
    )
    assert by_field(claim)["date:reserved_on"][3:] == ("match", "Fecha de separación")


def test_a_deadline_in_prose_is_bound_by_its_cue() -> None:
    """ "Tienes hasta el 25 de noviembre": the deadline. The message was sent on 10 November;
    that header date is not a business date."""
    claim = check_sentence(
        0,
        "Andrea tiene hasta el 25 de noviembre para firmar la minuta del 502.",
        [EMAIL_DEADLINE],
        KEPT,
    )

    assert claim.status == "verified"
    assert by_field(claim)["date:deadline"] == ("deadline", "--11-25", "--11-25", "match", None)
    sent = check_sentence(
        0, "La separación del 502 vence el 10 de noviembre.", [EMAIL_DEADLINE], KEPT
    )
    assert sent.status == "mismatch"


def test_a_record_is_identified_by_its_title() -> None:
    """The deal's body never says 502; its title does."""
    claim = check_sentence(
        0,
        "El deal del 502 tiene una separación de USD 3,000 recibida el 10 de noviembre.",
        [DEAL_502],
        KEPT,
    )

    assert claim.status == "verified"


def test_a_quoted_row_is_read_as_a_row_not_as_loose_numbers() -> None:
    """The mock model quotes rows whole; area (120 m²) and floor are not figures."""
    row_1501 = hit(PRICE_LIST, 6)
    claim = check_sentence(0, row_1501.text, [row_1501], [row_1501])

    assert claim.status == "verified"
    assert by_field(claim)["unit:None"][1:4] == ("1501", "1501", "match")


# The reported false verifications


@pytest.mark.parametrize("order", ["parking first", "row first"])
def test_a_parking_price_never_verifies_a_unit_price_in_either_citation_order(order: str) -> None:
    """USD 14,000 is in the cited parking row, and unit 502's row is cited too: the price is
    bound to 502's row, which holds USD 189,500."""
    cited = [PARKING_E01, ROW_502] if order == "parking first" else [ROW_502, PARKING_E01]
    claim = check_sentence(0, "El precio del departamento 502 es USD 14,000.", cited, KEPT)

    assert claim.status == "mismatch"
    assert by_field(claim)["amount:price"] == (
        "price",
        "14000.00",
        "189500.00",
        "differs",
        "Precio lista USD",
    )
    assert [e.chunk_id for e in claim.evidence] == [ROW_502.chunk_id]


def test_a_parking_row_alone_is_another_units_row() -> None:
    claim = check_sentence(0, "El precio del departamento 502 es USD 14,000.", [PARKING_E01], KEPT)

    assert claim.status == "mismatch"
    assert by_field(claim)["unit:None"] == (None, "502", "E-01", "differs", "Código")
    # The amount was never compared with a 502 row: unchecked, not "matches".
    assert by_field(claim)["amount:price"][3] == "unchecked"


def test_a_deposit_never_verifies_an_asking_price() -> None:
    """Unit 502's register row holds USD 3,000 as its deposit, not its price."""
    price = check_sentence(
        0, "El precio del departamento 502 es USD 3,000.", [SEPARATION_502], KEPT
    )
    deposit = check_sentence(
        0, "La separación del departamento 502 es de USD 3,000.", [SEPARATION_502], KEPT
    )

    assert price.status == "unchecked"
    assert all(c.result == "unchecked" for c in price.checks)
    assert deposit.status == "verified"


def test_an_asking_price_cited_to_the_deposit_and_the_list_is_bound_to_the_list() -> None:
    claim = check_sentence(0, "El precio del 502 es USD 3,000.", [SEPARATION_502, ROW_502], KEPT)

    assert claim.status == "mismatch"
    assert by_field(claim)["amount:price"][1:4] == ("3000.00", "189500.00", "differs")


@pytest.mark.parametrize("source", [SEPARATION_502, DEAL_502])
def test_a_deadline_never_matches_the_documents_update_date(source: Hit) -> None:
    """Both sources were last updated on 18 November; the deadline they hold is the 25th."""
    claim = check_sentence(
        0, "La separación del 502 vence el 18 de noviembre de 2026.", [source], KEPT
    )

    assert claim.status == "mismatch"
    assert by_field(claim)["date:deadline"][1:4] == ("2026-11-18", "2026-11-25", "differs")


def test_a_deadline_is_not_the_day_the_unit_was_reserved() -> None:
    """10 November is in the row, as the reservation day: not as the deadline."""
    claim = check_sentence(
        0, "La separación del 502 vence el 10 de noviembre de 2026.", [SEPARATION_502], KEPT
    )

    assert claim.status == "mismatch"
    assert by_field(claim)["date:deadline"][2:4] == ("2026-11-25", "differs")


def test_another_units_row_with_the_same_deposit_does_not_verify() -> None:
    claim = check_sentence(0, "La separación del 502 fue de USD 3,000.", [SEPARATION_305], KEPT)

    assert claim.status == "mismatch"
    assert by_field(claim)["unit:None"][1:4] == ("502", "305", "differs")


# Versions, currency, partial support and what is not checked


def test_a_figure_from_the_older_price_list_is_stale_and_names_the_newer() -> None:
    claim = check_sentence(0, "El 502 tiene precio de lista USD 182,000.", [ROW_502_V1], KEPT)

    assert claim.status == "stale"
    (evidence,) = claim.evidence
    assert evidence.updated == date(2026, 7, 1)
    assert evidence.newer is not None
    assert (evidence.newer.item_id, evidence.newer.updated) == (PRICE_LIST, date(2026, 10, 1))


def test_an_older_version_is_stale_only_if_the_newer_one_was_kept() -> None:
    claim = check_sentence(
        0, "El 502 tiene precio de lista USD 182,000.", [ROW_502_V1], [ROW_502_V1]
    )

    assert claim.status == "verified"


def test_the_old_price_cited_to_the_current_row_is_a_mismatch() -> None:
    claim = check_sentence(0, "El 502 tiene precio de lista USD 182,000.", [ROW_502], KEPT)

    assert claim.status == "mismatch"
    assert by_field(claim)["amount:price"][1:4] == ("182000.00", "189500.00", "differs")


def test_two_prices_of_one_unit_are_each_bound_to_their_own_row_in_either_order() -> None:
    text = "El 502 costaba USD 182,000 en julio y ahora tiene precio USD 189,500."
    forward = check_sentence(0, text, [ROW_502_V1, ROW_502], KEPT)
    reverse = check_sentence(0, text, [ROW_502, ROW_502_V1], KEPT)

    assert forward == reverse
    assert forward.status == "stale"
    amounts = {c.stated: c.chunk_id for c in forward.checks if c.field == "amount"}
    assert amounts == {"182000.00": ROW_502_V1.chunk_id, "189500.00": ROW_502.chunk_id}


def test_the_wrong_currency_is_a_mismatch() -> None:
    claim = check_sentence(0, "El 502 tiene precio de lista PEN 189,500.", [ROW_502], KEPT)

    assert claim.status == "mismatch"
    assert by_field(claim)["amount:price"][3] == "match"
    assert by_field(claim)["currency:price"][1:4] == ("PEN", "USD", "differs")


def test_partial_support_marks_what_was_and_was_not_checked() -> None:
    """The price list holds the price; it has no deposit. One figure is verified, the other
    stays unchecked, and the sentence is partial, never verified."""
    claim = check_sentence(
        0, "El 502 tiene precio de lista USD 189,500 y se separó con USD 3,000.", [ROW_502], KEPT
    )

    assert claim.status == "partial"
    assert by_field(claim)["amount:price"][3] == "match"
    assert by_field(claim)["amount:deposit"][2:4] == (None, "unchecked")


@pytest.mark.parametrize(
    ("sentence", "cited"),
    [
        # 238,500 is 803's price, cited beside 502's row.
        ("El precio es USD 238,500.", [ROW_502, ROW_803]),
        ("El precio es USD 238,500.", [ROW_803, ROW_502]),
        # 3,000 is unit 305's deposit.
        ("La separación es de USD 3,000.", [SEPARATION_305]),
    ],
)
def test_a_sentence_without_its_unit_is_never_verified(sentence: str, cited: list[Hit]) -> None:
    """With no unit in the sentence, the figure may be in some cited row but whose it is was
    never checked: partial at best, with the unit itself unchecked."""
    claim = check_sentence(0, sentence, cited, KEPT)

    assert claim.status == "partial"
    unit = next(c for c in claim.checks if c.field == "unit")
    assert (unit.stated, unit.found, unit.result, unit.chunk_id) == ("", None, "unchecked", None)


def test_a_figure_with_no_role_is_not_checked() -> None:
    """The deal's "Monto" is not a price or a deposit in so many words: not checked."""
    claim = check_sentence(0, "El deal del 502 es por USD 189,500.", [DEAL_502], KEPT)

    assert claim.status == "unchecked"
    assert claim.checks == []


def test_a_sentence_naming_two_units_is_not_checked() -> None:
    claim = check_sentence(
        0, "El 502 y el 803 tienen precio USD 189,500.", [ROW_502, ROW_803], KEPT
    )

    assert claim.status == "unchecked"


def test_a_sentence_with_nothing_to_check_is_only_cited() -> None:
    claim = check_sentence(0, "Lucía coordina la firma con la notaría.", [EMAIL_DEADLINE], KEPT)

    assert claim.status == "unchecked"
    assert claim.checks == []
    assert [e.chunk_id for e in claim.evidence] == [f"{EMAIL}#2"]


@pytest.mark.parametrize("text", ["Open 300 days a year.", "El piso 15 tiene 120 m²."])
def test_loose_numbers_are_not_amounts(text: str) -> None:
    assert check_sentence(0, text, [ROW_502], KEPT).status == "unchecked"


def test_a_partial_answer_keeps_every_sentence_with_its_own_status() -> None:
    answer = Answer(
        language="es",
        sentences=(
            Sentence("El 502 tiene precio de lista USD 189,500.", (ROW_502.chunk_id,)),
            Sentence("El precio del 502 es USD 14,000.", (PARKING_E01.chunk_id,)),
            Sentence(
                "La lista anterior tenía precio USD 182,000 para el 502.", (ROW_502_V1.chunk_id,)
            ),
            Sentence("Lucía coordina la firma.", (EMAIL_DEADLINE.chunk_id,)),
            Sentence("El 502 cuesta USD 189,500 y se separó con USD 3,000.", (ROW_502.chunk_id,)),
        ),
        not_found=False,
    )

    claims = check_claims(answer, [*KEPT, EMAIL_DEADLINE])

    assert [c.sentence for c in claims] == [0, 1, 2, 3, 4]
    assert [c.status for c in claims] == ["verified", "mismatch", "stale", "unchecked", "partial"]


def test_not_found_has_no_claims() -> None:
    assert check_claims(Answer(language="es", sentences=(), not_found=True), KEPT) == []


def test_a_chunk_that_was_not_kept_is_never_used() -> None:
    answer = Answer(
        language="es",
        sentences=(Sentence("El 502 tiene precio de lista USD 189,500.", (ROW_502.chunk_id,)),),
        not_found=False,
    )

    (claim,) = check_claims(answer, [ROW_803])

    assert claim.status == "unchecked" and claim.evidence == []


def test_verification_comes_only_from_a_match() -> None:
    """Whatever is cited, verified and stale need every check to be a match on a chunk."""
    sentences = [
        "El precio del departamento 502 es USD 14,000.",
        "El precio del departamento 502 es USD 3,000.",
        "La separación del 502 vence el 18 de noviembre de 2026.",
        "El 502 tiene precio de lista USD 189,500 y se separó con USD 3,000.",
    ]
    sources = [PARKING_E01, ROW_502, ROW_502_V1, SEPARATION_502, SEPARATION_305, DEAL_502]
    for text in sentences:
        for n in range(len(sources)):
            for cited in ([sources[n]], sources[n:] + sources[:n], sources[: n + 1][::-1]):
                claim = check_sentence(0, text, cited, KEPT)
                if claim.status in ("verified", "stale"):
                    assert claim.checks and all(
                        c.result == "match" and c.chunk_id for c in claim.checks
                    ), (text, [h.chunk_id for h in cited])
