"""
ecommerce_admin.py

Admin-only CRUD browser for the e-commerce warehouse tables (categories,
products, customers, orders, order_items, reviews). Lets an admin view,
search, sort, paginate, and edit the raw data seed_ecommerce.py populates,
without touching MySQL directly.

Wire into api.py:
    from ecommerce_admin import router as ecommerce_admin_router
    app.include_router(ecommerce_admin_router)
"""
import decimal
from datetime import datetime, date

from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel
from sqlalchemy import asc, desc, or_, cast, String
from sqlalchemy.orm import Session

import auth
import models
import ecommerce_models as ecm
from ecommerce_database import SessionLocal as EcomSessionLocal
from database import SessionLocal as MainSessionLocal
from ecommerce_cache import get_cached_table, refresh_table_cache
from ecommerce_query_utils import reset_ecommerce_vocabulary_cache

router = APIRouter(prefix="/ecommerce/admin/tables", tags=["ecommerce-admin-tables"])

# Tables whose name/city/country columns feed the ecommerce chatbot's
# typo-correction vocabulary (ecommerce_query_utils.py). Any create/update/
# delete on one of these needs to invalidate that cached word list so the
# next question picks up the change instead of matching against stale data.
_VOCAB_TABLES = {"customers", "products"}


def get_ecom_db():
    db = EcomSessionLocal()
    try:
        yield db
    finally:
        db.close()


def _audit(admin_email: str, action: str, details: str | None = None) -> None:
    """Writes to the main auth DB's audit_log — a separate connection from the
    ecommerce DB session these endpoints otherwise use. Best-effort: a logging
    hiccup should never block the actual edit."""
    try:
        with MainSessionLocal() as main_db:
            auth.log_audit(main_db, admin_email, action, details=details)
    except Exception:
        pass


# --------------------------------------------------------------------------
# Table registry — one entry per browsable table. `columns` drives both the
# API response shape and the frontend's auto-generated table/form. Column
# order here is the display order in the UI.
# --------------------------------------------------------------------------
TABLE_REGISTRY = {
    "categories": {
        "model": ecm.Category,
        "label": "Categories",
        "columns": ["id", "name", "parent_category_id"],
        "editable": ["name", "parent_category_id"],
        "required": ["name"],
        "search": ["name"],
        "types": {"parent_category_id": "int"},
    },
    "products": {
        "model": ecm.Product,
        "label": "Products",
        "columns": ["id", "name", "category_id", "price", "cost", "stock_qty", "created_at"],
        "editable": ["name", "category_id", "price", "cost", "stock_qty"],
        "required": ["name", "category_id", "price", "cost"],
        "search": ["name"],
        "types": {"category_id": "int", "price": "float", "cost": "float", "stock_qty": "int"},
    },
    "customers": {
        "model": ecm.Customer,
        "label": "Customers",
        "columns": ["id", "name", "email", "city", "country", "signup_date"],
        "editable": ["name", "email", "city", "country"],
        "required": ["name", "email"],
        "search": ["name", "email", "country", "city"],
        "types": {},
    },
    "orders": {
        "model": ecm.Order,
        "label": "Orders",
        "columns": ["id", "customer_id", "status", "order_date"],
        "editable": ["customer_id", "status"],
        "required": ["customer_id", "status"],
        "search": [],
        "types": {"customer_id": "int"},
    },
    "order_items": {
        "model": ecm.OrderItem,
        "label": "Order Items",
        "columns": ["id", "order_id", "product_id", "quantity", "unit_price"],
        "editable": ["order_id", "product_id", "quantity", "unit_price"],
        "required": ["order_id", "product_id", "quantity", "unit_price"],
        "search": [],
        "types": {"order_id": "int", "product_id": "int", "quantity": "int", "unit_price": "float"},
    },
    "reviews": {
        "model": ecm.Review,
        "label": "Reviews",
        # Display columns show the resolved customer/product NAMES, not the
        # raw foreign keys — list_rows() special-cases this table with a
        # live join (see _list_reviews_with_names) instead of the generic
        # column-based read below. "editable" still targets the real
        # product_id/customer_id columns so the edit form keeps working;
        # _list_reviews_with_names includes those ids in every row too,
        # they're just not part of the display column set.
        "columns": ["id", "customer_name", "product_name", "rating", "text", "created_at"],
        "editable": ["product_id", "customer_id", "rating", "text"],
        "required": ["product_id", "customer_id", "rating"],
        "search": ["text"],
        "types": {"product_id": "int", "customer_id": "int", "rating": "int"},
    },
}

PAGE_SIZE_DEFAULT = 25
PAGE_SIZE_MAX = 100


class RowWrite(BaseModel):
    values: dict


def _get_table_config(table_name: str) -> dict:
    config = TABLE_REGISTRY.get(table_name)
    if not config:
        raise HTTPException(status_code=404, detail=f"Unknown table '{table_name}'.")
    return config


def _json_safe(value):
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def _serialize_row(row, columns):
    return {col: _json_safe(getattr(row, col)) for col in columns}


def _coerce_value(raw, type_hint):
    if raw is None or raw == "":
        return None
    if type_hint == "int":
        return int(raw)
    if type_hint == "float":
        return float(raw)
    return raw


@router.get("")
def list_tables(admin: models.User = Depends(auth.get_current_admin)):
    """Powers the table picker in the frontend."""
    return [
        {
            "key": key,
            "label": cfg["label"],
            "columns": cfg["columns"],
            "editable": cfg["editable"],
            "required": cfg["required"],
        }
        for key, cfg in TABLE_REGISTRY.items()
    ]


def _list_reviews_with_names(
    db: Session, q: str | None, sort_by: str | None, sort_dir: str, page: int, page_size: int
) -> dict:
    """Reviews list, joined live to customers/products for display names.

    Each returned row includes BOTH the display fields (customer_name,
    product_name) AND the raw customer_id/product_id — the latter aren't
    in the reviews table's "columns" list so they're never rendered in
    the browser table, but the edit form (openDbRowForm on the frontend)
    reads them straight off the row object to prefill its inputs, so
    they still need to be present.
    """
    query = (
        db.query(ecm.Review, ecm.Customer.name.label("customer_name"), ecm.Product.name.label("product_name"))
        .join(ecm.Customer, ecm.Review.customer_id == ecm.Customer.id)
        .join(ecm.Product, ecm.Review.product_id == ecm.Product.id)
    )

    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(
            ecm.Review.text.ilike(like),
            ecm.Customer.name.ilike(like),
            ecm.Product.name.ilike(like),
        ))

    sort_map = {
        "id": ecm.Review.id,
        "customer_name": ecm.Customer.name,
        "product_name": ecm.Product.name,
        "rating": ecm.Review.rating,
        "created_at": ecm.Review.created_at,
    }
    order_fn = desc if sort_dir == "desc" else asc
    query = query.order_by(order_fn(sort_map.get(sort_by, ecm.Review.id)))

    total = query.count()
    page_rows = query.offset((page - 1) * page_size).limit(page_size).all()

    out_rows = [
        {
            "id": review.id,
            "customer_id": review.customer_id,
            "customer_name": customer_name,
            "product_id": review.product_id,
            "product_name": product_name,
            "rating": review.rating,
            "text": review.text,
            "created_at": _json_safe(review.created_at),
        }
        for review, customer_name, product_name in page_rows
    ]

    return {
        "rows": out_rows,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/{table_name}")
def list_rows(
    table_name: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(PAGE_SIZE_DEFAULT, ge=1, le=PAGE_SIZE_MAX),
    q: str | None = None,
    sort_by: str | None = None,
    sort_dir: str = Query("asc", pattern="^(asc|desc)$"),
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_ecom_db),
):
    config = _get_table_config(table_name)

    # Reviews are always resolved live against customers/products so the
    # browser can show WHO left each review and WHAT it's about, instead
    # of bare foreign-key ids. That means bypassing both the cache-first
    # path (the cached snapshot only has raw columns from ecm.Review
    # itself) and the generic query builder below (whose search/sort
    # target ecm.Review's own columns, not the joined display fields).
    if table_name == "reviews":
        return _list_reviews_with_names(db, q, sort_by, sort_dir, page, page_size)

    model = config["model"]
    sort_col = sort_by if sort_by in config["columns"] else "id"

    # --- Cache-first read ---------------------------------------------
    # The cache holds the FULL table (populated by ecommerce_import.py's
    # Excel step, or by the write-through refresh below), so search/sort/
    # pagination all happen in Python against that snapshot instead of
    # hitting MySQL. get_cached_table() returns None on a genuine miss
    # (never populated, expired, or Redis down) — that's the signal to
    # fall through to the DB path below, not "table is empty".
    cached_rows = get_cached_table(table_name)
    if cached_rows is not None:
        return _paginate_cached(cached_rows, config, q, sort_col, sort_dir, page, page_size)

    # --- Cache miss: query MySQL as before, then warm the cache --------
    query = db.query(model)

    if q and config["search"]:
        like = f"%{q.strip()}%"
        conditions = [cast(getattr(model, col), String).ilike(like) for col in config["search"]]
        query = query.filter(or_(*conditions))

    order_fn = desc if sort_dir == "desc" else asc
    query = query.order_by(order_fn(getattr(model, sort_col)))

    total = query.count()
    rows = query.offset((page - 1) * page_size).limit(page_size).all()

    # Warm the cache from the FULL table (not just this page/filter) so
    # the next request — even a different page, sort, or search term —
    # can be served from Redis instead of round-tripping to MySQL again.
    refresh_table_cache(db, model)

    return {
        "rows": [_serialize_row(r, config["columns"]) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


def _paginate_cached(cached_rows: list[dict], config: dict, q: str | None,
                      sort_col: str, sort_dir: str, page: int, page_size: int) -> dict:
    """Applies the same search/sort/pagination the MySQL path does, but
    against an in-memory list of cached rows instead of a SQL query."""
    rows = cached_rows
    if q and config["search"]:
        term = q.strip().lower()
        rows = [r for r in rows if any(term in str(r.get(col, "")).lower() for col in config["search"])]

    # None-safe sort key: rows with a missing/null sort column always
    # land at the end regardless of asc/desc, instead of erroring on a
    # None-vs-value comparison.
    rows = sorted(
        rows,
        key=lambda r: (r.get(sort_col) is None, r.get(sort_col)),
        reverse=(sort_dir == "desc"),
    )

    total = len(rows)
    start = (page - 1) * page_size
    page_rows = rows[start:start + page_size]

    return {
        "rows": [{col: r.get(col) for col in config["columns"]} for r in page_rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/customers/{customer_id}/detail")
def get_customer_detail(
    customer_id: int,
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_ecom_db),
):
    """Combined profile for the Database Browser's customer drill-down:
    the customer row + every order (with line items) + every review,
    each item/review joined to its product name so the modal doesn't
    need extra round trips.

    Registered as /customers/{id}/detail (3 path segments) so it doesn't
    collide with the generic /{table_name}/{row_id} routes below —
    FastAPI matches routes in declaration order, and this is declared
    first, but the extra segment makes the distinction unambiguous
    regardless of order.
    """
    customer = db.query(ecm.Customer).filter(ecm.Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    orders = (
        db.query(ecm.Order)
        .filter(ecm.Order.customer_id == customer_id)
        .order_by(ecm.Order.order_date.desc())
        .all()
    )
    order_ids = [o.id for o in orders]

    items_by_order = {}
    if order_ids:
        rows = (
            db.query(ecm.OrderItem, ecm.Product.name)
            .join(ecm.Product, ecm.OrderItem.product_id == ecm.Product.id)
            .filter(ecm.OrderItem.order_id.in_(order_ids))
            .all()
        )
        for item, product_name in rows:
            items_by_order.setdefault(item.order_id, []).append({
                "id": item.id,
                "product_id": item.product_id,
                "product_name": product_name,
                "quantity": item.quantity,
                "unit_price": _json_safe(item.unit_price),
            })

    orders_out = [
        {
            "id": o.id,
            "status": o.status,
            "order_date": _json_safe(o.order_date),
            "items": items_by_order.get(o.id, []),
        }
        for o in orders
    ]

    review_rows = (
        db.query(ecm.Review, ecm.Product.name)
        .join(ecm.Product, ecm.Review.product_id == ecm.Product.id)
        .filter(ecm.Review.customer_id == customer_id)
        .order_by(ecm.Review.created_at.desc())
        .all()
    )
    reviews_out = [
        {
            "id": r.id,
            "product_id": r.product_id,
            "product_name": pname,
            "rating": r.rating,
            "text": r.text,
            "created_at": _json_safe(r.created_at),
        }
        for r, pname in review_rows
    ]

    return {
        "customer": _serialize_row(customer, TABLE_REGISTRY["customers"]["columns"]),
        "orders": orders_out,
        "reviews": reviews_out,
    }


@router.get("/products/{product_id}/detail")
def get_product_detail(
    product_id: int,
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_ecom_db),
):
    """Combined profile for the Database Browser's product drill-down:
    the product row + purchase totals (orders, units sold, distinct
    customers) + one row per customer who's bought it (aggregated across
    all of their orders) + every review left on it, each resolved to the
    reviewer's name.

    Registered under /products/{id}/detail (3 path segments), same
    reasoning as get_customer_detail above — no collision with the
    generic single-segment /{table_name} routes.
    """
    product = db.query(ecm.Product).filter(ecm.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    # One row per order_item line for this product, joined out to its
    # order and the customer on that order.
    item_rows = (
        db.query(ecm.OrderItem, ecm.Order, ecm.Customer)
        .join(ecm.Order, ecm.OrderItem.order_id == ecm.Order.id)
        .join(ecm.Customer, ecm.Order.customer_id == ecm.Customer.id)
        .filter(ecm.OrderItem.product_id == product_id)
        .order_by(ecm.Order.order_date.desc())
        .all()
    )

    total_units_sold = sum(item.quantity for item, _order, _cust in item_rows)
    distinct_order_ids = {order.id for _item, order, _cust in item_rows}

    # Roll the line-item-level rows up to one entry per customer —
    # summing quantity and counting their distinct orders for this
    # product, rather than showing one row per individual purchase.
    buyers_by_customer: dict[int, dict] = {}
    for item, order, customer in item_rows:
        entry = buyers_by_customer.setdefault(customer.id, {
            "customer_id": customer.id,
            "name": customer.name,
            "email": customer.email,
            "quantity": 0,
            "order_ids": set(),
            "last_order_date": None,
        })
        entry["quantity"] += item.quantity
        entry["order_ids"].add(order.id)
        if entry["last_order_date"] is None or order.order_date > entry["last_order_date"]:
            entry["last_order_date"] = order.order_date

    buyers_out = sorted(
        (
            {
                "customer_id": b["customer_id"],
                "name": b["name"],
                "email": b["email"],
                "quantity": b["quantity"],
                "orders": len(b["order_ids"]),
                "last_order_date": _json_safe(b["last_order_date"]),
            }
            for b in buyers_by_customer.values()
        ),
        key=lambda b: b["quantity"],
        reverse=True,
    )

    review_rows = (
        db.query(ecm.Review, ecm.Customer.name)
        .join(ecm.Customer, ecm.Review.customer_id == ecm.Customer.id)
        .filter(ecm.Review.product_id == product_id)
        .order_by(ecm.Review.created_at.desc())
        .all()
    )
    reviews_out = [
        {
            "id": r.id,
            "customer_name": cname,
            "rating": r.rating,
            "text": r.text,
            "created_at": _json_safe(r.created_at),
        }
        for r, cname in review_rows
    ]

    return {
        "product": _serialize_row(product, TABLE_REGISTRY["products"]["columns"]),
        "total_orders": len(distinct_order_ids),
        "total_units_sold": total_units_sold,
        "total_customers": len(buyers_by_customer),
        "buyers": buyers_out,
        "reviews": reviews_out,
    }


@router.post("/{table_name}")
def create_row(
    table_name: str,
    body: RowWrite,
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_ecom_db),
):
    config = _get_table_config(table_name)
    model = config["model"]

    missing = [f for f in config["required"] if not body.values.get(f)]
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing required field(s): {', '.join(missing)}")

    kwargs = {}
    for col in config["editable"]:
        if col in body.values:
            kwargs[col] = _coerce_value(body.values[col], config["types"].get(col))

    try:
        row = model(**kwargs)
        db.add(row)
        db.commit()
        db.refresh(row)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Could not create row: {e}")

    # Keep the cache correct — without this, a table that's already
    # cached would silently hide this new row from cache-first reads.
    refresh_table_cache(db, model)
    if table_name in _VOCAB_TABLES:
        reset_ecommerce_vocabulary_cache()
    _audit(admin.email, f"create_{table_name}_row", details=str(kwargs))
    return _serialize_row(row, config["columns"])


@router.put("/{table_name}/{row_id}")
def update_row(
    table_name: str,
    row_id: int,
    body: RowWrite,
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_ecom_db),
):
    config = _get_table_config(table_name)
    model = config["model"]
    row = db.query(model).filter(model.id == row_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Row not found")

    for col in config["editable"]:
        if col in body.values:
            setattr(row, col, _coerce_value(body.values[col], config["types"].get(col)))

    try:
        db.commit()
        db.refresh(row)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Could not update row: {e}")

    refresh_table_cache(db, model)
    if table_name in _VOCAB_TABLES:
        reset_ecommerce_vocabulary_cache()
    _audit(admin.email, f"update_{table_name}_row", details=f"id={row_id}")
    return _serialize_row(row, config["columns"])


@router.delete("/{table_name}/{row_id}")
def delete_row(
    table_name: str,
    row_id: int,
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_ecom_db),
):
    config = _get_table_config(table_name)
    model = config["model"]
    row = db.query(model).filter(model.id == row_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Row not found")

    try:
        db.delete(row)
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail=f"Could not delete row — it may still be referenced by other rows: {e}",
        )

    refresh_table_cache(db, model)
    if table_name in _VOCAB_TABLES:
        reset_ecommerce_vocabulary_cache()
    _audit(admin.email, f"delete_{table_name}_row", details=f"id={row_id}")
    return {"message": "Row deleted"}