"""
Safety gate between "SQL the LLM wrote" and "SQL that touches a real
database connection". AST-based (sqlglot) rather than regex — walking
the parsed tree catches forbidden operations hidden inside a CTE or
subquery, and doesn't false-positive on a forbidden *word* that happens
to appear inside a string literal or column alias.
"""
import re
import sqlglot
from sqlglot import exp

MAX_LIMIT = 500
DEFAULT_LIMIT = 50
DIALECT = "postgres"

FORBIDDEN_NODE_TYPES = (
    exp.Insert, exp.Update, exp.Delete, exp.Drop, exp.Alter,
    exp.Create, exp.Grant, exp.Command,  # Command catches CALL/EXEC/LOCK/etc.
)


class UnsafeSQLError(Exception):
    pass


def validate_and_prepare_sql(sql: str) -> str:
    """Raises UnsafeSQLError if `sql` isn't a single safe SELECT.
    Otherwise returns a cleaned-up version with a LIMIT enforced."""
    if not sql or not sql.strip():
        raise UnsafeSQLError("Model returned an empty query.")

    cleaned = sql.strip().strip("`").strip()
    cleaned = re.sub(r"^```sql|```$", "", cleaned, flags=re.IGNORECASE).strip()
    cleaned = cleaned.rstrip(";").strip()

    try:
        statements = [s for s in sqlglot.parse(cleaned, read=DIALECT) if s is not None]
    except sqlglot.errors.ParseError as e:
        raise UnsafeSQLError(f"Could not parse generated SQL: {e}")

    if len(statements) != 1:
        raise UnsafeSQLError("Only a single SELECT statement is allowed.")

    tree = statements[0]
    if not isinstance(tree, exp.Select):
        raise UnsafeSQLError("Only SELECT queries are allowed.")

    forbidden = list(tree.find_all(*FORBIDDEN_NODE_TYPES))
    if forbidden:
        raise UnsafeSQLError(f"Query contains a forbidden operation: {type(forbidden[0]).__name__}")

    # Enforce a LIMIT so an aggregate-less query can't return an entire table.
    limit_node = tree.args.get("limit")
    if limit_node is not None:
        try:
            requested = int(limit_node.expression.this)
        except (TypeError, ValueError, AttributeError):
            requested = None
        if requested is None or requested > MAX_LIMIT:
            tree.set("limit", exp.Limit(expression=exp.Literal.number(MAX_LIMIT if requested else DEFAULT_LIMIT)))
    else:
        tree.set("limit", exp.Limit(expression=exp.Literal.number(DEFAULT_LIMIT)))

    return tree.sql(dialect=DIALECT)