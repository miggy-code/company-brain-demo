"""Claim evidence in the persona demo: each answer sentence carries its claim check, and the
evidence viewer reads the assessed content again, by item and content revision, as the
persona, every time it opens. Found: the same content, wherever its row is now. Changed: the
persona may open the item but the content was edited, and nothing of it is returned.
Unavailable: the persona may not open it (another persona, or after an unshare), worded the
same as an item that never existed.

Driven through the ASGI app with the fakes and the mock model, as test_web.py is."""

from collections.abc import Iterator
from typing import Any

import psycopg
import pytest
from panoptes.db import AuditDB
from tests.conftest import CasaPrado
from tests.test_web import PRICE_LIST, Web, _client, ask, events

from brain.answer.claims import revision_of
from brain.interfaces.web.service import DemoService, demo_service
from brain.runtime import ModelMode
from brain.tenancy.database import connect

PRICE_502 = "precio de lista 502 Mirador"
SEPARATION_502 = "separación 502 Mirador"
ROW_502 = f"{PRICE_LIST}#3"
ROW_502_V1 = "cp-drive-mirador-price-list-v1#3"
SEPARATION_ROW = "cp-drive-mirador-separations#2"


@pytest.fixture(scope="module")
def shared(
    casa_prado: CasaPrado, tmp_path_factory: pytest.TempPathFactory
) -> Iterator[DemoService]:
    """One backend over the session's Casa Prado, for tests that only read."""
    with demo_service(
        casa_prado.business_id,
        casa_prado.businesses_dir,
        tmp_path_factory.mktemp("evidence-data"),
        ModelMode.MOCK,
        poll_interval=0.05,
    ) as service:
        yield service


@pytest.fixture
def web(shared: DemoService) -> Web:
    return Web(shared, _client(shared))


@pytest.fixture
def fresh_web(fresh_casa_prado: CasaPrado) -> Iterator[Web]:
    """A backend over a Casa Prado of the test's own, for tests that change access."""
    with demo_service(
        fresh_casa_prado.business_id,
        fresh_casa_prado.businesses_dir,
        fresh_casa_prado.data_dir,
        ModelMode.MOCK,
        poll_interval=0.05,
    ) as service:
        yield Web(service, _client(service))


def stored(business_id: str, chunk_id: str) -> str:
    """A chunk's stored content, read on a connection of the test's own."""
    with connect(business_id) as conn:
        row = conn.execute("SELECT body FROM chunks WHERE id = %s", (chunk_id,)).fetchone()
    assert row is not None
    return str(row[0])


def evidence(web: Web, persona_id: str, chunk_id: str, revision: str | None = None) -> Any:
    """Ask for `chunk_id`'s item at `revision` (by default, the chunk's content now)."""
    item_id = chunk_id.split("#", 1)[0]
    if revision is None:
        revision = revision_of(stored(web.opened.business.id, chunk_id))
    return web.client.post(
        "/api/evidence",
        json={"persona_id": persona_id, "item_id": item_id, "revision": revision},
    )


UNAVAILABLE = {"status": "unavailable", "chunk": None}


def answer_of(web: Web, question: str, persona_id: str) -> dict[str, Any]:
    ((name, data), *_) = events(ask(web, question, [persona_id]))
    assert name == "answer" and data["status"] == "ok"
    return dict(data["answer"])


def claim_for(answer: dict[str, Any], chunk_id: str) -> dict[str, Any]:
    for n, sentence in enumerate(answer["sentences"]):
        if chunk_id in sentence["citations"]:
            claim = answer["claims"][n]
            assert claim["sentence"] == n
            return dict(claim)
    raise AssertionError(f"{chunk_id} is not cited")


# Claims in the normal ask flow


def test_every_sentence_carries_its_claim_check(web: Web) -> None:
    answer = answer_of(web, PRICE_502, "cp-lucia")

    assert len(answer["claims"]) == len(answer["sentences"])
    current = claim_for(answer, ROW_502)
    assert current["status"] == "verified"
    assert {c["field"]: c["stated"] for c in current["checks"]} == {
        "unit": "502",
        "amount": "189500.00",
        "currency": "USD",
    }
    (evidence_row,) = current["evidence"]
    assert evidence_row["chunk_id"] == ROW_502
    assert evidence_row["updated"] == "2026-10-01"


def test_conflicting_prices_mark_the_older_list_stale_and_keep_both(web: Web) -> None:
    """Both price lists are retrieved: the July row is kept, marked stale, and names the
    October list; the brain's note says which is newer."""
    answer = answer_of(web, PRICE_502, "cp-lucia")

    old = claim_for(answer, ROW_502_V1)
    assert old["status"] == "stale"
    (row,) = old["evidence"]
    assert row["newer"] == {
        "item_id": PRICE_LIST,
        "title": "Lista de precios Mirador del Parque",
        "updated": "2026-10-01",
    }
    assert "Las fuentes no coinciden" in answer["text"]


def test_a_reservation_is_checked_against_its_row(web: Web) -> None:
    answer = answer_of(web, SEPARATION_502, "cp-lucia")

    claim = claim_for(answer, SEPARATION_ROW)
    assert (claim["kind"], claim["status"]) == ("reservation", "verified")
    assert {(c["field"], c["stated"]) for c in claim["checks"]} >= {
        ("unit", "502"),
        ("amount", "3000.00"),
        ("currency", "USD"),
        ("date", "2026-11-25"),
    }


def test_claims_name_only_what_the_persona_was_given(web: Web) -> None:
    """Jorge (contractor) cannot see the price lists: no claim evidence or newer version of
    his names them."""
    answer = answer_of(web, PRICE_502, "cp-jorge")

    named = {
        name
        for claim in answer["claims"]
        for row in claim["evidence"]
        for name in [row["item_id"], (row["newer"] or {}).get("item_id")]
    }
    assert not {PRICE_LIST, "cp-drive-mirador-price-list-v1"} & named


# The evidence viewer


def test_the_assessed_row_is_served_with_its_version(web: Web) -> None:
    """The revision is the one the claim carries: what was checked is what is shown."""
    answer = answer_of(web, PRICE_502, "cp-lucia")
    (assessed,) = claim_for(answer, ROW_502)["evidence"]

    response = evidence(web, "cp-lucia", ROW_502, assessed["revision"])

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "found"
    chunk = body["chunk"]
    assert chunk["chunk_id"] == ROW_502 and chunk["location"] == "row 3"
    assert chunk["revision"] == assessed["revision"]
    assert chunk["text"].startswith("Unidad: 502;") and "189,500" in chunk["text"]
    assert chunk["updated"] == "2026-10-01" and chunk["newer"] is None


def test_an_older_row_names_the_newer_version_the_persona_may_see(web: Web) -> None:
    chunk = evidence(web, "cp-rosa", ROW_502_V1).json()["chunk"]

    assert chunk["updated"] == "2026-07-01"
    assert chunk["newer"]["item_id"] == PRICE_LIST


def test_another_persona_reads_the_row_as_unavailable(web: Web) -> None:
    """Switching persona rechecks access: Jorge may not see Lucía's row, and that reads the
    same as an item that does not exist, or a revision that never was."""
    revision = revision_of(stored(web.opened.business.id, ROW_502))
    other = evidence(web, "cp-jorge", ROW_502, revision)
    no_item = evidence(web, "cp-lucia", "cp-drive-no-such-item#1", revision)
    other_wrong_revision = evidence(web, "cp-jorge", ROW_502, "0" * 64)

    assert other.status_code == no_item.status_code == 200
    assert other.json() == no_item.json() == other_wrong_revision.json() == UNAVAILABLE


def audit_tail(web: Web) -> list[dict[str, Any]]:
    """The events of the last brain run in the audit log."""
    db = AuditDB.open_readonly(str(web.opened.world_paths.audit))
    try:
        mine = list(db.iter_events(agent_type="company_brain"))
    finally:
        db.close()
    last_run = mine[-1]["agent"]["run_id"]
    return [e for e in mine if e["agent"]["run_id"] == last_run]


def test_an_evidence_read_is_its_own_audited_run(web: Web) -> None:
    evidence(web, "cp-lucia", ROW_502)

    tail = audit_tail(web)
    assert [e["event_type"] for e in tail] == [
        "brain.question",
        "brain.retrieval",
        "brain.decision",
        "brain.tool_result",
    ]
    assert tail[-1]["attributes"]["chunk_ids"] == [ROW_502]


def test_a_newer_version_is_named_only_after_its_own_decision(web: Web) -> None:
    """The newer list's title and date are shown, so they pass the per-result decision and
    are audited like the row itself."""
    evidence(web, "cp-rosa", ROW_502_V1)

    tail = audit_tail(web)
    decisions = [e["action"]["target"] for e in tail if e["event_type"] == "brain.decision"]
    assert decisions == [ROW_502_V1, f"{PRICE_LIST}#1"]
    assert tail[-1]["attributes"]["chunk_ids"] == [ROW_502_V1, f"{PRICE_LIST}#1"]


def withdraw_ventas(business_id: str) -> None:
    """The ventas group comes off the October price list, and stays off."""
    with connect(business_id) as conn:
        conn.execute(
            "UPDATE items SET acl_principals = %s WHERE id = %s",
            (["group:gerencia@casaprado.example"], PRICE_LIST),
        )
        conn.commit()


def test_after_access_is_withdrawn_the_row_is_unavailable(
    fresh_web: Web, fresh_casa_prado: CasaPrado
) -> None:
    """The answer was checked while Lucía could see the price list; once the ventas group
    is off the file, her evidence is unavailable, while Rosa (gerencia) still sees it."""
    answer = answer_of(fresh_web, PRICE_502, "cp-lucia")
    claim = claim_for(answer, ROW_502)
    assert claim["status"] == "verified"
    (assessed,) = claim["evidence"]
    assert evidence(fresh_web, "cp-lucia", ROW_502, assessed["revision"]).json()["status"] == (
        "found"
    )

    withdraw_ventas(fresh_casa_prado.business_id)

    assert evidence(fresh_web, "cp-lucia", ROW_502, assessed["revision"]).json() == UNAVAILABLE
    assert evidence(fresh_web, "cp-rosa", ROW_502, assessed["revision"]).json()["status"] == (
        "found"
    )


def test_an_edited_row_is_changed_and_none_of_it_is_returned(
    fresh_web: Web, fresh_casa_prado: CasaPrado
) -> None:
    """The row was redacted after the answer: the check no longer describes it, so the
    viewer gets no content, only that it changed."""
    revision = revision_of(stored(fresh_casa_prado.business_id, ROW_502))
    with connect(fresh_casa_prado.business_id) as conn:
        conn.execute(
            "UPDATE chunks SET body = replace(body, '189,500', '[redactado]') WHERE id = %s",
            (ROW_502,),
        )
        conn.commit()

    body = evidence(fresh_web, "cp-lucia", ROW_502, revision).json()

    assert body == {"status": "changed", "chunk": None}
    # Changed is said only to someone who may open the item.
    assert evidence(fresh_web, "cp-jorge", ROW_502, revision).json() == UNAVAILABLE


def test_a_row_moved_within_its_item_is_found_where_it_is_now(
    fresh_web: Web, fresh_casa_prado: CasaPrado
) -> None:
    """Rows 2 and 3 swap places: the assessed content is now at row 2, and served from
    there; asking by the old position would have shown unit 305's row."""
    business = fresh_casa_prado.business_id
    revision = revision_of(stored(business, ROW_502))
    row_2 = f"{PRICE_LIST}#2"
    with connect(business) as conn:
        conn.execute(
            "UPDATE chunks c SET body = o.body, location = o.location FROM chunks o"
            " WHERE (c.id, o.id) IN ((%s, %s), (%s, %s))",
            (ROW_502, row_2, row_2, ROW_502),
        )
        conn.commit()
    assert "Unidad: 305" in stored(business, ROW_502)

    chunk = evidence(fresh_web, "cp-lucia", ROW_502, revision).json()["chunk"]

    assert chunk["chunk_id"] == row_2 and chunk["location"] == "row 3"
    assert chunk["text"].startswith("Unidad: 502;")


def test_the_newer_version_is_named_only_if_the_persona_may_see_it(
    fresh_web: Web, fresh_casa_prado: CasaPrado
) -> None:
    withdraw_ventas(fresh_casa_prado.business_id)

    lucia = evidence(fresh_web, "cp-lucia", ROW_502_V1).json()["chunk"]
    rosa = evidence(fresh_web, "cp-rosa", ROW_502_V1).json()["chunk"]

    assert lucia["newer"] is None
    assert rosa["newer"]["item_id"] == PRICE_LIST


def test_an_unshare_episode_restores_access_before_evidence_is_read(
    fresh_web: Web,
) -> None:
    """Evidence waits for the demo like an ask, so it never reads mid-episode; after the
    episode's restore, Lucía sees the row again."""
    stream = fresh_web.client.post(
        "/api/unshare",
        json={
            "item_id": PRICE_LIST,
            "persona_id": "cp-lucia",
            "question": PRICE_502,
            "personas": ["cp-lucia"],
        },
    )
    assert [name for name, _ in events(stream)][-2:] == ["restored", "done"]

    assert evidence(fresh_web, "cp-lucia", ROW_502).json()["status"] == "found"


# The endpoint's edges


def test_an_unknown_persona_is_not_found(web: Web) -> None:
    assert evidence(web, "cp-nobody", ROW_502).status_code == 404


def test_malformed_requests_are_refused_without_echoing_them(web: Web) -> None:
    good = {"persona_id": "cp-lucia", "item_id": PRICE_LIST, "revision": "a" * 64}
    for change in [
        {"item_id": "../etc"},
        {"item_id": "x' OR 1=1 --"},
        {"revision": "A" * 64},
        {"revision": "a" * 63},
        {"chunk_id": ROW_502},
    ]:
        response = web.client.post("/api/evidence", json={**good, **change})
        assert response.status_code == 422
        assert response.json() == {"detail": "invalid request"}


def test_evidence_reads_have_their_own_limit(shared: DemoService) -> None:
    client = _client(shared, evidence_per_10_min=2)
    body = {"persona_id": "cp-lucia", "item_id": PRICE_LIST, "revision": "a" * 64}

    assert client.post("/api/evidence", json=body).status_code == 200
    assert client.post("/api/evidence", json=body).status_code == 200
    over = client.post("/api/evidence", json=body)

    assert over.status_code == 429
    assert int(over.headers["retry-after"]) > 0
    # Answers are a separate bucket.
    assert (
        client.post("/api/ask", json={"question": PRICE_502, "personas": ["cp-rosa"]}).status_code
        == 200
    )


def test_each_evidence_read_ends_its_read_transaction(web: Web) -> None:
    evidence(web, "cp-lucia", ROW_502)

    assert web.opened.conn.info.transaction_status is psycopg.pq.TransactionStatus.IDLE
