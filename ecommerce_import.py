"""
Excel -> MySQL -> Redis import pipeline for the e-commerce warehouse.

Admin uploads ONE .xlsx workbook containing one sheet per table, sheet
names matching the keys below (same tables as ecommerce_admin.py's
TABLE_REGISTRY): categories, products, customers, orders, order_items,
reviews. Row 1 of each sheet must be column headers matching that
table's column names (an "id" column, if present, is ignored — MySQL
auto-increments it).

THREE STEPS, run per sheet found in the workbook, in dependency order:
  1. PARSE    — read the sheet into plain dicts.
  2. WRITE    — mode="replace" (default): TRUNCATE every existing row in
                that table (resetting auto-increment ids), then INSERT
                the freshly parsed rows.
                mode="append": skip the truncate entirely and INSERT the
                freshly parsed rows alongside whatever's already there.
  3. CACHE    — overwrite that table's Redis snapshot with what's now in
                the database, so cached reads never serve stale data.

Tables are inserted parents-before-children (categories -> products ->
customers -> orders -> order_items -> reviews) so foreign keys always
point at rows that already exist. In replace mode, all relevant tables
are truncated together in a single TRUNCATE ... RESTART IDENTITY CASCADE
statement, so ordering/FK concerns don't apply there. Append mode does
no deletion at all — but it does mean any "id" column in the sheet is
still dropped (ids auto-increment), so foreign-key-shaped columns like
order_items.order_id only make sense if they're self-consistent within
THIS SAME upload, not references to rows from a previous import.

The whole DB step (the truncate + all inserts, in replace mode; all
inserts, in append mode) runs as one transaction: if anything fails
partway through, everything rolls back and the old data is left
exactly as it was — you never end up with some tables wiped/appended
and others not.

Wire into api.py:
    from ecommerce_import import router as ecommerce_import_router
    app.include_router(ecommerce_import_router)

Requires: pip install openpyxl
"""
import io
from datetime import datetime

import openpyxl
from fastapi import APIRouter, File, Form, UploadFile, HTTPException, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

import auth
import models
import ecommerce_models as ecm
from ecommerce_database import SessionLocal as EcomSessionLocal
from ecommerce_cache import refresh_table_cache
from database import SessionLocal as MainSessionLocal
from ecommerce_query_utils import reset_ecommerce_vocabulary_cache

router = APIRouter(prefix="/ecommerce/admin", tags=["ecommerce-import"])

# Parent -> child order for INSERTs.
IMPORT_ORDER = ["categories", "products", "customers", "orders", "order_items", "reviews"]

TABLE_MODELS = {
    "categories": ecm.Category,
    "products": ecm.Product,
    "customers": ecm.Customer,
    "orders": ecm.Order,
    "order_items": ecm.OrderItem,
    "reviews": ecm.Review,
}

# Columns that need parsing into real datetimes if the sheet stored them
# as text instead of Excel's native date type.
DATETIME_COLUMNS = {"created_at", "signup_date", "order_date"}


def get_ecom_db():
    db = EcomSessionLocal()
    try:
        yield db
    finally:
        db.close()


def _audit(admin_email: str, action: str, details: str | None = None) -> None:
    """Writes to the main auth DB's audit_log on a separate connection —
    same pattern as ecommerce_admin.py's _audit(). Best-effort; a logging
    hiccup should never fail an import that already succeeded."""
    try:
        with MainSessionLocal() as main_db:
            auth.log_audit(main_db, admin_email, action, details=details)
    except Exception:
        pass


def _read_sheet_rows(ws) -> list[dict]:
    """Turns a worksheet into a list of {header: value} dicts using row 1
    as headers. Skips fully-blank rows (Excel often leaves trailing empty
    rows behind)."""
    rows_iter = ws.iter_rows(values_only=True)
    try:
        header_row = next(rows_iter)
    except StopIteration:
        return []
    headers = [str(h).strip() if h is not None else None for h in header_row]

    results = []
    for raw_row in rows_iter:
        if raw_row is None or all(v is None for v in raw_row):
            continue
        row = {h: v for h, v in zip(headers, raw_row) if h is not None}
        results.append(row)
    return results


def _coerce_row(row: dict) -> dict:
    """Drops 'id' (let the DB auto-increment) and empty cells, and parses
    date-like columns that arrived as plain text instead of real dates."""
    cleaned = {}
    for key, value in row.items():
        if key == "id" or value is None or value == "":
            continue
        if key in DATETIME_COLUMNS and not isinstance(value, datetime):
            try:
                value = datetime.fromisoformat(str(value))
            except ValueError:
                continue  # unparsable date — drop the field rather than fail the whole row
        cleaned[key] = value
    return cleaned


@router.post("/import-excel")
async def import_excel(
    file: UploadFile = File(...),
    mode: str = Form("replace"),
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_ecom_db),
):
    if not file.filename.lower().endswith((".xlsx", ".xlsm")):
        raise HTTPException(status_code=400, detail="Only .xlsx/.xlsm files are supported.")

    if mode not in ("replace", "append"):
        raise HTTPException(status_code=400, detail="mode must be 'replace' or 'append'.")
    is_append = mode == "append"

    # ---- STEP 1: parse whichever recognized sheets are present ----------
    try:
        raw_bytes = await file.read()
        workbook = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read that Excel file: {e}")

    sheet_rows: dict[str, list[dict]] = {}
    for table_name in IMPORT_ORDER:
        if table_name in workbook.sheetnames:
            sheet_rows[table_name] = _read_sheet_rows(workbook[table_name])

    if not sheet_rows:
        raise HTTPException(
            status_code=400,
            detail=f"No recognized sheets found. Expected sheet names from: {', '.join(IMPORT_ORDER)}",
        )

    summary = {}

    # ---- STEP 2: (replace mode only) truncate previous data, then insert -
    # Everything below is ONE transaction: nothing is committed until the
    # truncate (if any) and every insert has succeeded. If anything raises
    # partway through, db.rollback() undoes the whole thing and the tables
    # are left exactly as they were before this request.
    try:
        if not is_append:
            # TRUNCATE (not DELETE) so each table's auto-increment counter
            # resets to 1 -- otherwise the database keeps counting up from
            # wherever it left off, and re-inserted rows get NEW ids that
            # no longer match any fixed parent_category_id / category_id /
            # etc. values baked into the spreadsheet, causing a foreign
            # key violation on the very next import.
            # RESTART IDENTITY resets the counters; CASCADE lets one
            # statement truncate parent + child tables together regardless
            # of FK order (it will also empty any OTHER table that
            # references one of these, even if that table's sheet wasn't
            # included in this upload -- expected here since a full
            # "replace" is meant to reset the whole related dataset).
            table_names = [name for name in IMPORT_ORDER if name in sheet_rows]
            if table_names:
                quoted = ", ".join(table_names)
                db.execute(text(f"TRUNCATE TABLE {quoted} RESTART IDENTITY CASCADE"))
        # Append mode skips deletion entirely — existing rows are left
        # untouched, new rows are inserted alongside them below.

        for table_name in IMPORT_ORDER:                  # parents first
            if table_name not in sheet_rows:
                continue
            model = TABLE_MODELS[table_name]
            rows = [_coerce_row(r) for r in sheet_rows[table_name]]
            if rows:
                db.bulk_insert_mappings(model, rows)
            summary[table_name] = len(rows)

        db.commit()   # <-- single commit point for the entire import
    except Exception as e:
        db.rollback()
        verb = "add rows" if is_append else "replace data"
        raise HTTPException(status_code=500, detail=f"Import failed ({verb}) — no changes were kept: {e}")

    # ---- STEP 3: refresh Redis cache from what's now actually in the DB --
    for table_name in sheet_rows:
        refresh_table_cache(db, TABLE_MODELS[table_name])

    # customers/products feed the ecommerce chatbot's typo-correction
    # vocabulary (ecommerce_query_utils.py) — invalidate the cached word
    # list so newly imported/replaced names are recognized on the very
    # next question instead of waiting for a process restart.
    if "customers" in sheet_rows or "products" in sheet_rows:
        reset_ecommerce_vocabulary_cache()

    _audit(admin.email, "import_ecommerce_excel", details=f"mode={mode} {summary}")

    message = (
        "Import complete: new rows added alongside existing data, cache refreshed."
        if is_append else
        "Import complete: previous rows deleted, new rows inserted, cache refreshed."
    )
    return {
        "message": message,
        "mode": mode,
        "tables_imported": summary,
    }