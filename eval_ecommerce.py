"""
Guardrails & eval harness for the e-commerce text-to-SQL agent (Step 7).

Runs a fixed set of natural-language questions with known-correct
reference SQL through the SAME pipeline ecommerce_api.py uses (prompt,
LLM, sql_guard), then checks whether the generated query returns the
SAME DATA as the reference query — not whether the SQL text matches
word-for-word. The model will phrase queries differently every run
(different aliases, different join order); what has to stay stable is
the answer a user would actually see.

Run this any time you touch:
  - semantic_layer.yaml (schema/metric/rule changes)
  - SQL_SYSTEM_PROMPT in ecommerce_api.py
  - sql_guard.py's validation rules

Usage:
    python eval_ecommerce.py
    python eval_ecommerce.py --verbose        # show generated SQL for every case
    python eval_ecommerce.py --save-report     # write a timestamped JSON report

Exit code is 0 if every case passed, 1 otherwise — safe to wire into a
pre-deploy check or CI step.
"""
from dotenv import load_dotenv
load_dotenv()


import argparse
import decimal
import json
import os
import sys
import time
from collections import Counter
from datetime import datetime, date

from sqlalchemy import text

from ecommerce_api import get_llm, SQL_SYSTEM_PROMPT, _extract_json
from semantic_layer import build_prompt_context
from sql_guard import validate_and_prepare_sql, UnsafeSQLError
from ecommerce_database import readonly_engine

QUERY_TIMEOUT_SECONDS = 10
VALUE_TOLERANCE_PCT = 0.02  # 2% slack for rounding differences between queries


# ==========================================================
# The test set — 15-20 questions with a hand-written reference query.
# Half mirror the few-shot examples in semantic_layer.yaml (sanity check
# the agent hasn't regressed on cases it's basically been shown), half are
# new phrasings/questions to check it generalizes rather than memorizes.
# ==========================================================
TEST_CASES = [
    {
        "question": "What was total revenue last month?",
        "expected_sql": """
            SELECT ROUND(SUM(oi.quantity * oi.unit_price), 2) AS total_revenue
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE o.status = 'completed'
              AND o.order_date >= DATE_SUB(CURDATE(), INTERVAL 1 MONTH)
              AND o.order_date < CURDATE();
        """,
    },
    {
        "question": "Top 5 best-selling products by units sold",
        "expected_sql": """
            SELECT p.name, SUM(oi.quantity) AS units_sold
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN products p ON oi.product_id = p.id
            WHERE o.status = 'completed'
            GROUP BY p.id, p.name
            ORDER BY units_sold DESC
            LIMIT 5;
        """,
    },
    {
        "question": "Which category made the most revenue this year?",
        "expected_sql": """
            SELECT c.name AS category, ROUND(SUM(oi.quantity * oi.unit_price), 2) AS total_revenue
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN products p ON oi.product_id = p.id
            JOIN categories c ON p.category_id = c.id
            WHERE o.status = 'completed'
              AND YEAR(o.order_date) = YEAR(CURDATE())
            GROUP BY c.id, c.name
            ORDER BY total_revenue DESC
            LIMIT 1;
        """,
    },
    {
        "question": "Average order value by country",
        "expected_sql": """
            SELECT cu.country,
                   ROUND(SUM(oi.quantity * oi.unit_price) / COUNT(DISTINCT o.id), 2) AS avg_order_value
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN customers cu ON o.customer_id = cu.id
            WHERE o.status = 'completed'
            GROUP BY cu.country
            ORDER BY avg_order_value DESC
            LIMIT 20;
        """,
    },
    {
        "question": "How many customers signed up each month this year?",
        "expected_sql": """
            SELECT DATE_FORMAT(signup_date, '%Y-%m') AS month, COUNT(*) AS new_customers
            FROM customers
            WHERE YEAR(signup_date) = YEAR(CURDATE())
            GROUP BY month
            ORDER BY month;
        """,
    },
    {
        "question": "Which products have the highest profit margin?",
        "expected_sql": """
            SELECT p.name, ROUND(SUM(oi.quantity * (oi.unit_price - p.cost)), 2) AS total_margin
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN products p ON oi.product_id = p.id
            WHERE o.status = 'completed'
            GROUP BY p.id, p.name
            ORDER BY total_margin DESC
            LIMIT 10;
        """,
    },
    {
        "question": "Which products have the lowest average rating?",
        "expected_sql": """
            SELECT p.name, ROUND(AVG(r.rating), 2) AS avg_rating, COUNT(*) AS review_count
            FROM reviews r
            JOIN products p ON r.product_id = p.id
            GROUP BY p.id, p.name
            HAVING COUNT(*) >= 3
            ORDER BY avg_rating ASC
            LIMIT 10;
        """,
    },
    {
        "question": "Compare Q1 vs Q2 revenue this year",
        "expected_sql": """
            SELECT
              CASE WHEN QUARTER(o.order_date) = 1 THEN 'Q1' ELSE 'Q2' END AS quarter,
              ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE o.status = 'completed'
              AND YEAR(o.order_date) = YEAR(CURDATE())
              AND QUARTER(o.order_date) IN (1, 2)
            GROUP BY quarter
            ORDER BY quarter;
        """,
    },
    {
        "question": "List all subcategories under Electronics",
        "expected_sql": """
            SELECT child.name AS subcategory
            FROM categories child
            JOIN categories parent ON child.parent_category_id = parent.id
            WHERE parent.name = 'Electronics';
        """,
    },
    {
        "question": "How many products are currently out of stock?",
        "expected_sql": "SELECT COUNT(*) AS out_of_stock_count FROM products WHERE stock_qty = 0;",
    },
    {
        "question": "What is the total number of completed orders?",
        "expected_sql": "SELECT COUNT(*) AS completed_orders FROM orders WHERE status = 'completed';",
    },
    {
        "question": "How many distinct customers have placed at least one completed order?",
        "expected_sql": """
            SELECT COUNT(DISTINCT o.customer_id) AS customers_with_orders
            FROM orders o
            WHERE o.status = 'completed';
        """,
    },
    {
        "question": "What is the average rating across all products?",
        "expected_sql": "SELECT ROUND(AVG(rating), 2) AS avg_rating FROM reviews;",
    },
    {
        "question": "Which country has the most customers?",
        "expected_sql": """
            SELECT country, COUNT(*) AS customer_count
            FROM customers
            GROUP BY country
            ORDER BY customer_count DESC
            LIMIT 1;
        """,
    },
    {
        "question": "What is the total revenue from cancelled orders?",
        "expected_sql": """
            SELECT ROUND(SUM(oi.quantity * oi.unit_price), 2) AS cancelled_revenue
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE o.status = 'cancelled';
        """,
    },
    {
        "question": "How many products does each top-level category have?",
        "expected_sql": """
            SELECT parent.name AS top_category, COUNT(p.id) AS product_count
            FROM products p
            JOIN categories child ON p.category_id = child.id
            JOIN categories parent ON child.parent_category_id = parent.id
            GROUP BY parent.name
            ORDER BY product_count DESC;
        """,
    },
    {
        "question": "What is the highest single order total by revenue?",
        "expected_sql": """
            SELECT o.id AS order_id, ROUND(SUM(oi.quantity * oi.unit_price), 2) AS order_total
            FROM orders o
            JOIN order_items oi ON oi.order_id = o.id
            GROUP BY o.id
            ORDER BY order_total DESC
            LIMIT 1;
        """,
    },
    {
        "question": "What percentage of orders are refunded?",
        "expected_sql": """
            SELECT ROUND(100.0 * SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) / COUNT(*), 2) AS refunded_pct
            FROM orders;
        """,
    },
]


# ==========================================================
# Helpers
# ==========================================================

def _json_safe(value):
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def _run_sql(sql: str):
    with readonly_engine.connect() as conn:
        try:
            conn.execute(text(f"SET SESSION MAX_EXECUTION_TIME={QUERY_TIMEOUT_SECONDS * 1000}"))
        except Exception:
            # MariaDB (what XAMPP ships) doesn't support this MySQL-only
            # setting — harmless to skip, the query just runs without a
            # server-side timeout instead of failing outright.
            pass
        result = conn.execute(text(sql))
        columns = list(result.keys())
        rows = [
            {col: _json_safe(val) for col, val in zip(columns, row)}
            for row in result.fetchmany(500)
        ]
    return columns, rows


def _normalize(v):
    if isinstance(v, float):
        return round(v, 2)
    if isinstance(v, str):
        return v.strip().lower()
    return v


def results_match(expected_rows, actual_rows, tolerance_pct=VALUE_TOLERANCE_PCT):
    """Execution-accuracy comparison: ignores column names/order/aliasing,
    cares only about the multiset of row VALUES actually returned.

    Special-cased for the very common "single aggregate number" shape
    (e.g. total_revenue, out_of_stock_count) since the generated query
    might return one extra column (like a label) alongside the number —
    we just need the expected number to show up somewhere in that row,
    within a small tolerance for rounding.
    """
    if len(expected_rows) != len(actual_rows):
        return False, f"row count mismatch: expected {len(expected_rows)}, got {len(actual_rows)}"

    if len(expected_rows) == 0:
        return True, ""

    if len(expected_rows) == 1 and len(expected_rows[0]) == 1:
        exp_val = _normalize(list(expected_rows[0].values())[0])
        actual_vals = [_normalize(v) for v in actual_rows[0].values()]
        if isinstance(exp_val, (int, float)):
            for av in actual_vals:
                if isinstance(av, (int, float)):
                    slack = max(0.01, abs(exp_val) * tolerance_pct)
                    if abs(av - exp_val) <= slack:
                        return True, ""
            return False, f"expected {exp_val}, generated row values were {actual_vals}"
        else:
            if exp_val in actual_vals:
                return True, ""
            return False, f"expected {exp_val!r}, generated row values were {actual_vals}"

    def value_multiset(rows):
        return Counter(
            tuple(sorted(str(_normalize(v)) for v in row.values()))
            for row in rows
        )

    exp_set = value_multiset(expected_rows)
    act_set = value_multiset(actual_rows)
    if exp_set == act_set:
        return True, ""
    return False, "row contents differ (values found don't match, ignoring column names/order)"


def generate_sql(question: str) -> tuple[str | None, str | None, str | None]:
    """Runs question -> SQL through the exact same prompt/model path as
    ecommerce_api.py. Returns (safe_sql, candidate_sql, error_message)."""
    llm = get_llm()
    prompt = SQL_SYSTEM_PROMPT.format(
        schema_context=build_prompt_context(),
        history="(no prior messages)",
        question=question,
    )
    raw = llm.invoke(prompt)
    raw_text = raw.content if hasattr(raw, "content") else str(raw)

    try:
        parsed = _extract_json(raw_text)
        candidate_sql = parsed["sql"]
    except Exception:
        return None, None, "Model did not return valid JSON"

    try:
        safe_sql = validate_and_prepare_sql(candidate_sql)
    except UnsafeSQLError as e:
        return None, candidate_sql, f"Rejected by sql_guard: {e}"

    return safe_sql, candidate_sql, None


# ==========================================================
# Runner
# ==========================================================

def run_eval(verbose: bool = False) -> list[dict]:
    results = []
    total = len(TEST_CASES)

    for i, case in enumerate(TEST_CASES, start=1):
        question = case["question"]
        print(f"[{i}/{total}] {question}")
        started = time.time()
        record = {"question": question, "status": "fail", "detail": ""}

        try:
            expected_sql = validate_and_prepare_sql(case["expected_sql"])
            _, expected_rows = _run_sql(expected_sql)
        except Exception as e:
            record["status"] = "error"
            record["detail"] = f"Reference SQL itself failed to run: {e}"
            record["elapsed_sec"] = round(time.time() - started, 2)
            results.append(record)
            print(f"   ✗ ERROR — {record['detail']}")
            continue

        safe_sql, candidate_sql, gen_error = generate_sql(question)
        record["generated_sql"] = candidate_sql
        record["safe_sql"] = safe_sql

        if gen_error:
            record["status"] = "fail"
            record["detail"] = gen_error
            record["elapsed_sec"] = round(time.time() - started, 2)
            results.append(record)
            print(f"   ✗ FAIL — {gen_error}")
            continue

        try:
            _, actual_rows = _run_sql(safe_sql)
        except Exception as e:
            record["status"] = "fail"
            record["detail"] = f"Generated SQL failed to execute: {e}"
            record["elapsed_sec"] = round(time.time() - started, 2)
            results.append(record)
            print(f"   ✗ FAIL — {record['detail']}")
            continue

        passed, detail = results_match(expected_rows, actual_rows)
        record["status"] = "pass" if passed else "fail"
        record["detail"] = detail
        record["elapsed_sec"] = round(time.time() - started, 2)
        results.append(record)

        if passed:
            print(f"   ✓ PASS ({record['elapsed_sec']}s)")
        else:
            print(f"   ✗ FAIL — {detail}")

        if verbose:
            print(f"     generated: {candidate_sql}")

    return results


def print_summary(results: list[dict]) -> None:
    total = len(results)
    passed = sum(1 for r in results if r["status"] == "pass")
    failed = [r for r in results if r["status"] != "pass"]

    print("\n" + "=" * 60)
    print(f"RESULT: {passed}/{total} passed ({round(100 * passed / total, 1)}%)")
    print("=" * 60)

    if failed:
        print("\nFailures:")
        for r in failed:
            print(f"  - [{r['status'].upper()}] {r['question']}")
            print(f"      {r['detail']}")


def save_report(results: list[dict]) -> str:
    os.makedirs("eval_reports", exist_ok=True)
    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    path = os.path.join("eval_reports", f"ecommerce_eval_{timestamp}.json")
    total = len(results)
    passed = sum(1 for r in results if r["status"] == "pass")
    report = {
        "run_at_utc": datetime.utcnow().isoformat(),
        "total": total,
        "passed": passed,
        "pass_rate": round(passed / total, 4) if total else 0,
        "results": results,
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, default=str)
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Eval harness for the e-commerce text-to-SQL agent")
    parser.add_argument("--verbose", action="store_true", help="print generated SQL for every case")
    parser.add_argument("--save-report", action="store_true", help="write a timestamped JSON report to eval_reports/")
    args = parser.parse_args()

    print(f"Running {len(TEST_CASES)} eval cases against the e-commerce text-to-SQL agent...\n")
    results = run_eval(verbose=args.verbose)
    print_summary(results)

    if args.save_report:
        path = save_report(results)
        print(f"\nReport saved to {path}")

    all_passed = all(r["status"] == "pass" for r in results)
    sys.exit(0 if all_passed else 1)