"""Write web/lib/evidence.json: the recorded ranking comparison the page shows.

Everything comes from a committed eval report (`reports/<label>.json`), the golden set and the
item fixtures. Nothing is re-run or estimated here. Run from the repository root:

    uv run python web/scripts/evidence.py

and commit the JSON with the page. `web/lib/evidence.test.ts` checks it against the report.
"""

import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / "reports" / "2026-11-22-first.json"
# The production ranking re-run after the agentgate 0.3 upgrade (golden suite, same index).
RERUN = ROOT / "reports" / "2026-11-24-agentgate-0-3.json"
BUSINESS = ROOT / "businesses" / "casa-prado"
OUT = ROOT / "web" / "lib" / "evidence.json"

RANKINGS = ["keyword", "vector", "hybrid", "hybrid_rerank"]
# Picked to show each pipeline's strengths and its failures, including where reranking loses.
QUESTIONS = ["g02", "g01", "g09", "g54", "g24"]
METRICS = ["recall_at_8", "mrr", "correctness", "citation_precision", "false_not_found"]


def main() -> None:
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    golden = {
        q["id"]: q
        for q in yaml.safe_load((BUSINESS / "evals" / "golden.yaml").read_text("utf-8"))[
            "questions"
        ]
    }
    items: dict[str, dict[str, str]] = {}
    for source in ("drive", "gmail", "slack", "hubspot"):
        for item in yaml.safe_load((BUSINESS / "items" / f"{source}.yaml").read_text("utf-8")):
            items[item["id"]] = {
                "title": item["title"],
                "source": item["source"],
                "location": item["location"],
            }
    people = {p["id"]: p for p in yaml.safe_load((BUSINESS / "people.yaml").read_text("utf-8"))}

    retrieval: dict[str, dict[str, dict]] = {}
    for row in report["rows"]["retrieval"]:
        retrieval.setdefault(row["question"], {})[row["ranking"]] = row

    used: set[str] = set()
    questions = []
    for qid in QUESTIONS:
        q = golden[qid]
        rows = retrieval[qid]
        results = {}
        for ranking in RANKINGS:
            row = rows[ranking]
            used.update(row["items"])
            results[ranking] = {
                "items": row["items"],
                "recall": row["recall"],
                "mrr": row["mrr"],
            }
        used.update(q["expected_items"])
        questions.append(
            {
                "id": qid,
                "question": q["question"],
                "language": q["language"],
                "cross_language": bool(q.get("cross_language")),
                "asker": {"id": q["asker"], "name": people[q["asker"]]["name"]},
                "expected": q["expected_items"],
                "results": results,
            }
        )

    meta = report["meta"]
    rerun = json.loads(RERUN.read_text(encoding="utf-8"))
    out = {
        "report": REPORT.relative_to(ROOT).as_posix(),
        "date": meta["date"],
        "commit": meta["commit"],
        "answer_model": meta["answer_model"]["name"],
        "grader_model": meta["grader_model"],
        "index": meta["index"],
        "questions_total": meta["questions"],
        "repeats": meta["repeats"],
        "rankings": {r: summary(report["rankings"][r]) for r in RANKINGS},
        "rerun": {
            "report": RERUN.relative_to(ROOT).as_posix(),
            "date": rerun["meta"]["date"],
            "commit": rerun["meta"]["commit"],
            "ranking": "hybrid_rerank",
            **summary(rerun["rankings"]["hybrid_rerank"]),
        },
        "questions": questions,
        "items": {i: items[i] for i in sorted(used)},
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")


def summary(ranking: dict) -> dict:
    return {
        **{m: ranking[m] for m in METRICS},
        "search_p50_ms": ranking["counts"]["search_p50_ms"],
        "ask_p50_ms": ranking["counts"]["ask_p50_ms"],
        "usd_per_answer": ranking["counts"]["answer_usd_per_answer"],
    }


if __name__ == "__main__":
    main()
