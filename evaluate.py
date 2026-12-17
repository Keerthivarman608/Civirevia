"""Replay synthetic petitions and compare the same history with and without place checks."""
import argparse
from collections import Counter
from statistics import median
from time import perf_counter
from model import Classifier, analyse, read_csv, tokens, urgency


def check_phrasing(model):
    """Fictional examples outside training and template generation."""
    attempts = []
    for row in read_csv("checks.csv"):
        topic, terms = tokens(row["text"])
        route, score = model.predict(terms)[0]
        priority, _ = urgency(row["text"])
        attempts.append(dict(text=row["text"], language=row["language"],
            expected=row["department"], predicted=route, priority=priority,
            expected_priority=row["priority"], review=not topic or score < .60))
    return attempts


def evaluate(model, rows, details=None):
    test = [r for r in rows if r["split"] == "test"]
    known = [r for r in rows if r["split"] == "train" and r["followup"] == "0"]
    totals, errors = Counter(), []
    for row in sorted(test, key=lambda x: x["reported"]):
        q = {k:row[k] for k in ["text","ward","asset","landmark","reported"]}
        earlier = [x for x in known if x["reported"] < q["reported"]]
        result = analyse(model, q, earlier)
        route = result["routes"][0][0]
        totals["reports"] += 1
        totals["routing"] += route == row["department"]
        totals["priority"] += result["priority"] == row["priority"]
        if details is not None:
            details.append(dict(language=row["language"], expected=row["department"], predicted=route,
                                expected_priority=row["priority"], priority=result["priority"],
                                summary=result["summary"], text=row["text"]))
        if row["followup"] == "0":
            totals["first"] += 1
            totals["false_links"] += bool(result["matches"])
            known.append(row)
            continue

        # Both methods see the same earlier cases. The baseline sorts by text alone.
        query_vector = model.vector(tokens(q["text"])[1])
        def similarity(old):
            vec = model.vector(tokens(old["text"])[1])
            return sum(value * vec.get(word, 0) for word, value in query_vector.items())
        text_rank = sorted(earlier, key=similarity, reverse=True)
        text_ids = [old["case_id"] for old in text_rank]
        correct_id = row["case_id"]
        totals["text_only"] += correct_id in text_ids[:1]
        totals["text_top3"] += correct_id in text_ids[:3]
        totals["followups"] += 1
        candidates = [m["case"] for m in result["matches"]]
        correct = correct_id in candidates[:1]
        totals["suggested"] += bool(candidates)
        totals["retrieved"] += correct
        totals["top3"] += correct_id in candidates[:3]
        before = correct and result["outcome"] == row["outcome"]
        totals["before"] += before
        if result["question"] and row["answer"]:
            result = analyse(model, q, earlier, row["answer"])
        success = correct and result["outcome"] == row["outcome"]
        totals["after"] += success
        if details is not None:
            details[-1].update(outcome=row["outcome"], before=before, after=success)
        if not success:
            errors.append(dict(case=correct_id, expected=row["outcome"],
                               actual=result["outcome"], text=q["text"]))
    return dict(totals, errors=errors, probes=check_phrasing(model))


def metrics(pairs):
    """Rows are expected labels, columns are predicted labels."""
    matrix = Counter(pairs)
    labels = sorted({label for pair in matrix for label in pair})
    f1 = []
    print("Prediction columns in order:", ", ".join(labels))
    print("Expected         Count   Precision   Recall      F1    Confusion matrix")
    for label in labels:
        row = [matrix[label, other] for other in labels]
        tp = matrix[label, label]
        precision = tp / max(1, sum(matrix[other, label] for other in labels))
        recall = tp / max(1, sum(row))
        f1.append(2 * precision * recall / (precision + recall) if tp else 0)
        print(f"{label:16} {sum(row):5} {precision:11.3f} {recall:8.3f} {f1[-1]:7.3f}    {row}")
    print(f"Macro-F1 {sum(f1) / len(f1):.3f}")


def benchmark(model):
    history = read_csv("cases.csv")
    # Replay each of the eight examples at a later date, when its original is in history.
    samples = [dict(r, reported="2026-12-18T09:40") for r in history]
    durations = []
    for _ in range(30):
        for report in samples:
            start = perf_counter()
            analyse(model, report, history)
            durations.append(1000 * (perf_counter() - start))
    p95 = sorted(durations)[int(.95 * len(durations)) - 1]
    print(f"Warm analyses ({len(durations)}, eight cases): median {median(durations):.3f} ms, p95 {p95:.3f} ms")
    print("Excludes the browser, database and network.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--details", action="store_true", help="Show class metrics and local timings")
    args = parser.parse_args()
    rows = read_csv("petitions.csv")
    start = perf_counter()
    model = Classifier(rows)
    fit_ms = 1000 * (perf_counter() - start)
    details = []
    scores = evaluate(model, rows, details)
    checks = scores.pop("probes")
    errors = scores.pop("errors")
    print("Scripted replay", scores)
    for x in errors:
        print(x["case"], x["expected"], "->", x["actual"], x["text"])
    for name, attempts in [("Template test", details), ("Separate wording check", checks)]:
        print("\n" + name)
        for lang in sorted({x["language"] for x in attempts}) + ["All"]:
            part = [x for x in attempts if lang == "All" or x["language"] == lang]
            right = sum(x["expected"] == x["predicted"] for x in part)
            risks = sum(x["priority"] == x["expected_priority"] for x in part)
            print(f"{lang:9} routing {right}/{len(part)}   priority {risks}/{len(part)}")
        if args.details:
            metrics([(x["expected"], x["predicted"]) for x in attempts])
            metrics([(x["expected_priority"], x["priority"]) for x in attempts])
    for x in checks:
        if x["predicted"] != x["expected"] or x["priority"] != x["expected_priority"]:
            print(x["text"], "Expected", x["expected"], x["expected_priority"],
                  "Predicted", x["predicted"], x["priority"])
    if args.details:
        for outcome in sorted({x["outcome"] for x in details if "outcome" in x}):
            group = [x for x in details if x.get("outcome") == outcome]
            print(outcome, "before", sum(x["before"] for x in group),
                  "after", sum(x["after"] for x in group), "of", len(group))
        print(f"Model fit {fit_ms:.3f} ms")
        benchmark(model)
