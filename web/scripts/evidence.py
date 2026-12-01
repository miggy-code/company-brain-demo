"""Write web/lib/evidence.json: the recorded ranking comparison the page shows.

Everything comes from a committed eval report (`reports/<label>.json`), the golden set and the
item fixtures. Nothing is re-run or estimated here. Run from the repository root:

    uv run python web/scripts/evidence.py

and commit the JSON with the page. `web/lib/evidence.test.ts` checks it against the report.
"""

import json
import random
from pathlib import Path
from statistics import mean

import yaml

from brain.answer.compose import detect_language
from brain.ingest.items import load_items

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
# The report's own interval method: 95% percentile bootstrap over questions, fixed seed.
RESAMPLES = 2000
SEED = 7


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
    # Each item's language, by the same detector the brain uses on questions and answers.
    languages = {
        item.id: detect_language(" ".join([item.title, *item._texts()]))
        for item in load_items(BUSINESS / "items")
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
        "by_language": by_language(report, golden),
        "questions": questions,
        "items": {i: items[i] for i in sorted(used)},
        "languages": dict(sorted(languages.items())),
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")


def by_language(report: dict, golden: dict) -> dict:
    """Recall@8, MRR and false not-found per ranking, split by whether the question is in the
    language of the documents that answer it. Questions with an answer only (64 of 80)."""
    answerable = {q for q, g in golden.items() if g.get("expected_items")}
    cross = {q for q in answerable if golden[q].get("cross_language")}
    out: dict[str, dict] = {}
    for ranking in RANKINGS:
        retrieval = {
            r["question"]: r
            for r in report["rows"]["retrieval"]
            if r["ranking"] == ranking and r["question"] in answerable
        }
        nf: dict[str, list[float]] = {}
        for r in report["rows"]["answers"]:
            if r["ranking"] == ranking and r["question"] in answerable:
                nf.setdefault(r["question"], []).append(1.0 if r["not_found"] else 0.0)
        out[ranking] = {}
        for slice_, ids in (("same", sorted(answerable - cross)), ("cross", sorted(cross))):
            out[ranking][slice_] = {
                "recall_at_8": interval([retrieval[q]["recall"] for q in ids]),
                "mrr": interval([retrieval[q]["mrr"] for q in ids]),
                "false_not_found": interval([mean(nf[q]) for q in ids]),
            }
    return out


def interval(values: list[float]) -> dict:
    rng = random.Random(SEED)
    n = len(values)
    means = sorted(mean(rng.choices(values, k=n)) for _ in range(RESAMPLES))
    return {
        "mean": mean(values),
        "low": means[int(0.025 * RESAMPLES)],
        "high": means[int(0.975 * RESAMPLES) - 1],
        "n": n,
    }


def summary(ranking: dict) -> dict:
    return {
        **{m: ranking[m] for m in METRICS},
        "search_p50_ms": ranking["counts"]["search_p50_ms"],
        "ask_p50_ms": ranking["counts"]["ask_p50_ms"],
        "usd_per_answer": ranking["counts"]["answer_usd_per_answer"],
    }


if __name__ == "__main__":
    main()
