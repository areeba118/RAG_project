"""
Semantic layer for the e-commerce text-to-SQL agent.

The actual content lives in semantic_layer.yaml — schema, metrics,
synonyms, rules, and the few-shot example bank, all human-edited. This
file only loads that YAML and renders it into the prompt string
ecommerce_api.py sends to the LLM.

Why a curated semantic layer instead of dumping raw SHOW TABLES /
DESCRIBE output into the prompt: LLMs misuse raw schema dumps constantly
— wrong join keys, ambiguous column names, invented metrics. Handing it
a description of what each table MEANS, how tables join, canonical
metric formulas, and worked examples is the single biggest lever for
text-to-SQL accuracy — bigger than model choice.

Keep semantic_layer.yaml human-edited, not generated. Every time you add
a table, add its description there AND at least one example query that
uses it.
"""
import os
import yaml

_YAML_PATH = os.path.join(os.path.dirname(__file__), "semantic_layer.yaml")

with open(_YAML_PATH, "r", encoding="utf-8") as f:
    _SPEC = yaml.safe_load(f)


def _render_schema_context() -> str:
    lines = ["You are querying a PostgreSQL database named `clothing_search` with this schema:\n"]

    for table_name, table in _SPEC["tables"].items():
        lines.append(f"TABLE {table_name}")
        if table.get("description"):
            lines.append(f"  -- {' '.join(table['description'].split())}")
        for col_name, col in table.get("columns", {}).items():
            col_type = col.get("type", "")
            note = f"  -- {col['note']}" if col.get("note") else ""
            lines.append(f"  {col_name} {col_type}{note}")
        lines.append("")

    lines.append("JOIN PATHS")
    for table in _SPEC["tables"].values():
        for join in table.get("joins", []):
            lines.append(f"  {join}")
    lines.append("")

    lines.append("CANONICAL METRIC DEFINITIONS — use these exact formulas, don't invent new ones")
    for metric_name, formula in _SPEC["metrics"].items():
        lines.append(f"  {metric_name:<22} = {formula}")
    for metric_name, note in _SPEC.get("default_filters", {}).items():
        lines.append(f'  "{metric_name}" {note}')
    lines.append("")

    lines.append("TERM SYNONYMS")
    for term, canonical in _SPEC["synonyms"].items():
        lines.append(f'  "{term}" -> {canonical}')
    lines.append("")

    lines.append("RULES")
    for rule in _SPEC["rules"]:
        lines.append(f"  - {rule}")

    return "\n".join(lines)


SCHEMA_CONTEXT = _render_schema_context()
FEW_SHOT_EXAMPLES = _SPEC["examples"]  # list of {"question": ..., "sql": ...}


def build_prompt_context() -> str:
    """Assembles schema description + few-shot examples into one prompt
    block. Same name/signature as before — ecommerce_api.py's /chat and
    /schema endpoints call this unchanged."""
    examples_text = "\n\n".join(
        f"Q: {ex['question']}\nSQL:\n{ex['sql'].strip()}" for ex in FEW_SHOT_EXAMPLES
    )
    return f"{SCHEMA_CONTEXT}\n\nEXAMPLE QUESTIONS AND QUERIES\n{examples_text}"