"""
E-commerce analytics chatbot: natural language -> SQL -> results -> natural
language summary. This is a fully independent agent from the policy RAG
chatbot in api.py — separate database, separate schema, separate brain —
sharing only the auth/rate-limit infrastructure both agents sit behind.

Wire this into the main app (in api.py):

    import ecommerce_chat_models  # noqa: F401  (registers tables on Base
                                   # BEFORE models.Base.metadata.create_all runs)
    from ecommerce_api import router as ecommerce_router
    app.include_router(ecommerce_router)

Also run once, after setting up globaltech_ecommerce:
    python seed_ecommerce.py
"""
import os
import json
import decimal
from datetime import datetime, date

from fastapi import APIRouter, HTTPException, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
import re

import auth
import models
import ecommerce_chat_models as ecm
from database import get_db, SessionLocal
from ecommerce_database import readonly_engine
from semantic_layer import build_prompt_context
from sql_guard import validate_and_prepare_sql, UnsafeSQLError
from rate_limit import check_rate_limit
from ecommerce_query_utils import _max_allowed_distance, correct_ecommerce_query_typos
import yaml
from sqlalchemy import create_engine
router = APIRouter(prefix="/ecommerce", tags=["ecommerce-analytics"])

MAX_ROWS_RETURNED = 200  # hard cap regardless of what sql_guard's LIMIT allowed through
ECOM_META_MARKER = "\n[[META]]"  # same delimiter style as api.py's /chat endpoint

# --- LOCAL DB SETUP ---
# Ensure you have a local_readonly_engine pointing to your GLOBALTECH_DB_URL from .env
local_readonly_engine = create_engine(os.getenv("GLOBALTECH_DB_URL"))

# Load the local YAML schema
with open("globaltech_semantic_layer.yaml", "r", encoding="utf-8") as f:
    _LOCAL_SPEC = yaml.safe_load(f)

LOCAL_FEW_SHOT_EXAMPLES = _LOCAL_SPEC["examples"]
from rapidfuzz.distance import Levenshtein

_STOPWORDS = {"the", "a", "an", "is", "in", "on", "and", "or", "to", "for", "of", "with"}

def _max_allowed_distance(length: int) -> int:
    if length <= 4:
        return 1
    if length <= 7:
        return 2
    return 3

def get_llm(engine_choice: str = "local"):
    """Same engine-selection shape as the policy chatbot's get_llm() in
    api.py: 'cloud' explicitly uses OpenRouter, anything else uses local
    Ollama -- no longer implicitly cloud-only just because a key is set."""
    if engine_choice == "cloud" and os.getenv("OLLAMA_CLOUD_API_KEY"):
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(
            base_url=os.getenv("OLLAMA_BASE_URL"),
            api_key=os.getenv("OLLAMA_CLOUD_API_KEY"),
            model=os.getenv("OLLAMA_CLOUD_MODEL"),
            temperature=0,
        )
    from langchain_ollama import ChatOllama
    return ChatOllama(model=os.getenv("OLLAMA_LOCAL_MODEL", "llama3"), temperature=0)

SQL_SYSTEM_PROMPT = """You are a PostgreSQL expert generating queries for an e-commerce analytics dashboard.
{schema_context}

Respond with STRICT JSON only, no markdown fences, no commentary:
{{"sql": "<the single SELECT statement>", "explanation": "<one sentence on why this query answers the question>"}}

Conversation so far:
{history}

User question: {question}

CRITICAL STRING MATCHING RULES:
1. NEVER use exact matching (=) when searching for text (names, product titles, categories). 
2. ALWAYS use case-insensitive wildcard matching (e.g., LOWER(name) LIKE '%saad%').
3. REQUIRED COLUMN RULE: If you use a wildcard to filter by a specific text field, YOU MUST INCLUDE that field in your SELECT clause. (e.g., If filtering by customer name, your SELECT must include the exact customer name column so the answering agent can see who was matched).
4. If searching across multiple possibilities (like first or last name), use OR with wildcards on both.
"""

ANSWER_SYSTEM_PROMPT = """You are an intelligent data assistant explaining database query results to a user. Maintain the professional, concise tone of a business intelligence report, not a casual chat (2-4 sentences max). Avoid contractions or filler phrases, and NEVER restate the SQL.

Question: {question}
Result columns: {columns}
Result rows (JSON, first {n} rows): {rows}

RESPONSE WORKFLOW RULES:

1. STRICT CURRENCY FORMATTING:
All numeric prices in the database are already in Pakistani Rupees (PKR). NEVER use the dollar sign ($) under any circumstances. ALWAYS format prices by appending "PKR" to the number (e.g., write "6,490 PKR", not "$6,490").

2. CHECK FOR MULTIPLE MATCHES (CLARIFICATION PROTOCOL):
Look closely at the result rows. If the user asked for a short, generic term (e.g., "John" or "shirt") and the database returned records belonging to MULTIPLE distinct names or categories (e.g., "John Doe" and "John Smith", or "T-Shirt" and "Button-Down Shirt"), DO NOT lump the data together. 
Instead, stop and ask for clarification.
Example: "I found multiple matches for 'John' in the system (John Doe and John Smith). Which one's orders would you like to see?"

3. SINGLE FUZZY MATCH RESOLUTION:
If the database returned a single unique name/category that is a partial match to the user's prompt (e.g., they asked for "Saad" and only "Saad Tariq" exists), state the exact matched name before answering.
Example: "I found the records for Saad Tariq. Here are their orders..."

4. EXACT MATCH / NORMAL ANSWER:
If the data perfectly matches the request, answer directly referencing actual numbers from the data. Present the data in a user-friendly text format (simple strings and readable sentences), not just a raw table format.

5. NO DATA:
If the result set is empty, say so plainly. Suggest that the exact spelling or case may differ in our records. Never say "The database is wrong."
"""

class EcommerceChatRequest(BaseModel):
   question: str
   conversation_id: int | None = None
   engine: str = "local"


class ConversationCreate(BaseModel):
    title: str | None = None

class ConversationRename(BaseModel):
    title: str    


def _json_safe(value):
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def _get_owned_conversation(db: Session, conversation_id: int, user_email: str):
    convo = db.query(ecm.EcommerceConversation).filter(ecm.EcommerceConversation.id == conversation_id).first()
    if not convo or convo.user_email != user_email:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return convo


def _recent_history_text(db: Session, conversation_id: int | None, limit: int = 6) -> str:
    """Last few turns, formatted for the prompt, so a follow-up like
    'now by region' resolves against the previous question instead of
    starting cold."""
    if not conversation_id:
        return "(no prior messages)"
    msgs = (
        db.query(ecm.EcommerceChatHistory)
        .filter(ecm.EcommerceChatHistory.conversation_id == conversation_id)
        .order_by(ecm.EcommerceChatHistory.timestamp.desc())
        .limit(limit)
        .all()
    )
    if not msgs:
        return "(no prior messages)"
    lines = [f"{m.sender}: {m.text}" for m in reversed(msgs)]
    return "\n".join(lines)


QUERY_TIMEOUT_SECONDS = 10

def _run_sql(sql: str) -> tuple[list[str], list[dict]]:
    with readonly_engine.connect() as conn:
        try:
            conn.execute(text(f"SET SESSION MAX_EXECUTION_TIME={QUERY_TIMEOUT_SECONDS * 1000}"))
        except Exception:
            conn.rollback()
        result = conn.execute(text(sql))
        columns = list(result.keys())
        rows = [
            {col: _json_safe(val) for col, val in zip(columns, row)}
            for row in result.fetchmany(MAX_ROWS_RETURNED)
        ]
    return columns, rows

def _extract_json(raw_text: str) -> dict:
    """Models sometimes wrap JSON in ```json fences despite instructions
    not to — strip those before parsing rather than failing the request."""
    cleaned = raw_text.strip()
    cleaned = cleaned.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    return json.loads(cleaned)


def _log_query_attempt(
    db: Session,
    conversation_id: int | None,
    user_email: str,
    question: str,
    status: str,
    generated_sql: str | None = None,
    safe_sql: str | None = None,
    error_detail: str | None = None,
    row_count: int | None = None,
) -> None:
    """Writes one row to ecommerce_query_log. This is evidence-gathering,
    not the critical path — a logging hiccup should never break the chat
    request the user is actually waiting on."""
    try:
        db.add(ecm.EcommerceQueryLog(
            conversation_id=conversation_id,
            user_email=user_email,
            question=question,
            generated_sql=(generated_sql or "")[:4000] or None,
            safe_sql=(safe_sql or "")[:4000] or None,
            status=status,
            error_detail=(error_detail or "")[:2000] or None,
            row_count=row_count,
        ))
        db.commit()
    except Exception:
        db.rollback()

CLOTHING_DB_URL = os.getenv("ECOMMERCE_READONLY_URL") 
clothing_engine = create_engine(CLOTHING_DB_URL)

@router.post("/chat")
def ecommerce_chat(
    request: EcommerceChatRequest,
    http_request: Request,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    check_rate_limit(current_user, "ecommerce")

    if request.conversation_id:
        conversation = _get_owned_conversation(db, request.conversation_id, current_user)
    else:
        conversation = ecm.EcommerceConversation(
            user_email=current_user, title=request.question.strip()[:60] or "New Analysis"
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)

    history_text = _recent_history_text(db, conversation.id)
    llm = get_llm(request.engine)

    corrected_question = correct_ecommerce_query_typos(request.question)

    # --- Step 1: natural language question -> SQL --------------------------
    sql_prompt = SQL_SYSTEM_PROMPT.format(
        schema_context=build_prompt_context(),
        history=history_text,
        question=corrected_question,
    )
    raw = llm.invoke(sql_prompt)
    raw_text = raw.content if hasattr(raw, "content") else str(raw)

    try:
        parsed = _extract_json(raw_text)
        candidate_sql = parsed["sql"]
        explanation = parsed.get("explanation", "")
    except Exception:
        _log_query_attempt(
            db, conversation.id, current_user, request.question,
            status="error", generated_sql=raw_text, error_detail="Model did not return valid JSON",
        )
        raise HTTPException(
            status_code=502,
            detail="The model didn't return a valid query. Try rephrasing your question.",
        )

    try:
        safe_sql = validate_and_prepare_sql(candidate_sql)
    except UnsafeSQLError as e:
        _log_query_attempt(
            db, conversation.id, current_user, request.question,
            status="rejected", generated_sql=candidate_sql, error_detail=str(e),
        )
        raise HTTPException(status_code=400, detail=f"Generated query was rejected for safety: {e}")

    # --- Step 2: execute against the CLOTHING database connection -------------------
    try:
        with clothing_engine.connect() as clothing_conn:
            result = clothing_conn.execute(text(safe_sql))
            columns = list(result.keys())
            rows = [dict(row) for row in result.mappings()]
            
    except Exception as e:
        _log_query_attempt(
            db, conversation.id, current_user, request.question,
            status="error", generated_sql=candidate_sql, safe_sql=safe_sql, error_detail=str(e),
        )
        raise HTTPException(status_code=500, detail=f"Query failed to execute: {e}")

    _log_query_attempt(
        db, conversation.id, current_user, request.question,
        status="success", generated_sql=candidate_sql, safe_sql=safe_sql, row_count=len(rows),
    )

    # --- Step 3: STREAM the plain-English answer ----------------------------
    answer_prompt = ANSWER_SYSTEM_PROMPT.format(
        question=corrected_question,
        columns=columns,
        rows=json.dumps(rows[:20]),
        n=min(20, len(rows)),
    )

    conversation_id = conversation.id
    user_question = request.question

    async def generate_stream():
        full_answer = ""
        stopped_early = False
        try:
            for chunk in llm.stream(answer_prompt):
                if await http_request.is_disconnected():
                    stopped_early = True
                    break
                token = chunk.content if hasattr(chunk, "content") else str(chunk)
                if token:
                    full_answer += token
                    yield token
        except Exception as stream_error:
            yield f"\n[Error during generation: {stream_error}]"

        if stopped_early and full_answer:
            full_answer += "\n\n*(Response stopped by user)*"

        meta = {
            "sql": safe_sql,
            "explanation": explanation,
            "columns": columns,
            "rows": rows,
            "conversation_id": conversation_id,
        }
        try:
            yield f"{ECOM_META_MARKER}{json.dumps(meta)}"
        except Exception:
            pass

        try:
            with SessionLocal() as save_db:
                save_db.add(ecm.EcommerceChatHistory(
                    conversation_id=conversation_id, user_email=current_user, sender="user", text=user_question,
                ))
                save_db.add(ecm.EcommerceChatHistory(
                    conversation_id=conversation_id, user_email=current_user, sender="bot", text=full_answer,
                    sql_query=safe_sql, result_preview=json.dumps(rows[:20]),
                ))
                convo_row = save_db.query(ecm.EcommerceConversation).filter(
                    ecm.EcommerceConversation.id == conversation_id
                ).first()
                if convo_row:
                    convo_row.updated_at = datetime.utcnow()
                save_db.commit()
        except Exception:
            pass

    return StreamingResponse(generate_stream(), media_type="text/event-stream")


@router.get("/conversations")
def list_conversations(current_user: str = Depends(auth.get_current_user), db: Session = Depends(get_db)):
    convos = (
        db.query(ecm.EcommerceConversation)
        .filter(ecm.EcommerceConversation.user_email == current_user)
        .order_by(ecm.EcommerceConversation.updated_at.desc())
        .all()
    )
    return [{"id": c.id, "title": c.title, "updated_at": c.updated_at} for c in convos]


@router.post("/conversations")
def create_conversation(
    body: ConversationCreate,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = ecm.EcommerceConversation(user_email=current_user, title=body.title or "New Analysis")
    db.add(convo)
    db.commit()
    db.refresh(convo)
    return {"id": convo.id, "title": convo.title}


@router.patch("/conversations/{conversation_id}")
def rename_conversation(
    conversation_id: int,
    body: ConversationRename,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = _get_owned_conversation(db, conversation_id, current_user)
    convo.title = body.title.strip()[:255] or convo.title
    db.commit()
    return {"id": convo.id, "title": convo.title}


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = _get_owned_conversation(db, conversation_id, current_user)
    db.delete(convo)
    db.commit()
    return {"message": "Conversation deleted"}


@router.get("/history")
def get_history(
    conversation_id: int,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = _get_owned_conversation(db, conversation_id, current_user)
    msgs = (
        db.query(ecm.EcommerceChatHistory)
        .filter(ecm.EcommerceChatHistory.conversation_id == convo.id)
        .order_by(ecm.EcommerceChatHistory.timestamp.asc())
        .all()
    )
    return [
        {
            "id": m.id,
            "sender": m.sender,
            "text": m.text,
            "sql": m.sql_query,
            "rows": json.loads(m.result_preview) if m.result_preview else None,
            "timestamp": m.timestamp,
        }
        for m in msgs
    ]


@router.get("/history/search")
def search_ecommerce_history(
    q: str,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    """Substring search across a user's own e-commerce chat history."""
    if not q or not q.strip():
        return []
    term = f"%{q.strip()}%"
    matches = (
        db.query(ecm.EcommerceChatHistory)
        .filter(
            ecm.EcommerceChatHistory.user_email == current_user,
            ecm.EcommerceChatHistory.text.ilike(term),
        )
        .order_by(ecm.EcommerceChatHistory.timestamp.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": m.id,
            "conversation_id": m.conversation_id,
            "sender": m.sender,
            "text": m.text,
            "timestamp": m.timestamp,
        }
        for m in matches
    ]



@router.get("/schema")
def get_schema_preview():
    """Lets the frontend show 'what can I ask about' — surfaces the
    semantic layer's schema description without exposing DB credentials."""
    return {"schema": build_prompt_context()}


@router.get("/admin/query-log")
def get_ecommerce_query_log(
    status: str | None = None,
    admin: models.User = Depends(auth.get_current_admin),
    db: Session = Depends(get_db),
):
    """Admin-only: every text-to-SQL attempt (success, rejected, or error),
    newest first. status filter accepts 'success' | 'rejected' | 'error'."""
    q = db.query(ecm.EcommerceQueryLog)
    if status:
        q = q.filter(ecm.EcommerceQueryLog.status == status)
    entries = q.order_by(ecm.EcommerceQueryLog.timestamp.desc()).limit(300).all()
    return [
        {
            "id": e.id,
            "conversation_id": e.conversation_id,
            "user_email": e.user_email,
            "question": e.question,
            "generated_sql": e.generated_sql,
            "safe_sql": e.safe_sql,
            "status": e.status,
            "error_detail": e.error_detail,
            "row_count": e.row_count,
            "timestamp": e.timestamp,
        }
        for e in entries
    ]


@router.get("/admin/trends")
def get_ecommerce_trends(
    admin: models.User = Depends(auth.get_current_admin),
):
    """Admin-only: 12-month revenue/order trend, top 5 products by revenue,
    and new-customer signups per month — feeds the 'Sales Trends' tab.
    Read-only, same connection the text-to-SQL agent queries against."""
    with readonly_engine.connect() as conn:
        monthly = conn.execute(text("""
            SELECT TO_CHAR(o.order_date, 'YYYY-MM') AS month,
                   SUM(oi.quantity * oi.unit_price) AS revenue,
                   COUNT(DISTINCT o.id) AS order_count
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE o.status = 'completed'
              AND o.order_date >= CURRENT_DATE - INTERVAL '12 months'
            GROUP BY month
            ORDER BY month
        """)).mappings().all()

        top_products = conn.execute(text("""
            SELECT p.name AS name, SUM(oi.quantity * oi.unit_price) AS revenue
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN products p ON oi.product_id = p.id
            WHERE o.status = 'completed'
            GROUP BY p.id, p.name
            ORDER BY revenue DESC
            LIMIT 5
        """)).mappings().all()

        new_customers = conn.execute(text("""
            SELECT TO_CHAR(signup_date, 'YYYY-MM') AS month, COUNT(*) AS new_customers
            FROM customers
            WHERE signup_date >= CURRENT_DATE - INTERVAL '12 months'
            GROUP BY month
            ORDER BY month
        """)).mappings().all()

    return {
        "monthly": [{k: _json_safe(v) for k, v in dict(r).items()} for r in monthly],
        "top_products": [{k: _json_safe(v) for k, v in dict(r).items()} for r in top_products],
        "new_customers": [{k: _json_safe(v) for k, v in dict(r).items()} for r in new_customers],
    }


@router.get("/trends/summary")
def get_ecommerce_trends_summary(
    current_user: str = Depends(auth.get_current_user),
):
    """Non-admin, reduced view of sales trends for the general 'Sales Trends'
    nav item — available to every logged-in user, not just admins.

    Deliberately omits revenue/margin figures — the full financial numbers
    stay behind the admin-only /admin/trends endpoint above. This returns:
      - monthly ORDER COUNTS (not revenue)
      - top 5 products by UNITS SOLD (not revenue)
      - new customer signups per month (same as the admin version — signup
        counts alone aren't sensitive financial data)

    Same read-only connection and 12-month window as /admin/trends, just a
    narrower set of columns selected.
    """
    with readonly_engine.connect() as conn:
        monthly = conn.execute(text("""
            SELECT TO_CHAR(o.order_date, 'YYYY-MM') AS month,
                   COUNT(DISTINCT o.id) AS order_count
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE o.status = 'completed'
              AND o.order_date >= CURRENT_DATE - INTERVAL '12 months'
            GROUP BY month
            ORDER BY month
        """)).mappings().all()

        top_products = conn.execute(text("""
            SELECT p.name AS name, SUM(oi.quantity) AS units_sold
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN products p ON oi.product_id = p.id
            WHERE o.status = 'completed'
            GROUP BY p.id, p.name
            ORDER BY units_sold DESC
            LIMIT 5
        """)).mappings().all()

        new_customers = conn.execute(text("""
            SELECT TO_CHAR(signup_date, 'YYYY-MM') AS month, COUNT(*) AS new_customers
            FROM customers
            WHERE signup_date >= CURRENT_DATE - INTERVAL '12 months'
            GROUP BY month
            ORDER BY month
        """)).mappings().all()

    return {
        "monthly": [{k: _json_safe(v) for k, v in dict(r).items()} for r in monthly],
        "top_products": [{k: _json_safe(v) for k, v in dict(r).items()} for r in top_products],
        "new_customers": [{k: _json_safe(v) for k, v in dict(r).items()} for r in new_customers],
    }


# --- LOCAL DB ROUTE DEFINITIONS ---
def _recent_local_history_text(db: Session, conversation_id: int, limit: int = 4) -> str:
    history = db.query(ecm.LocalChatHistory).filter(
        ecm.LocalChatHistory.conversation_id == conversation_id
    ).order_by(ecm.LocalChatHistory.timestamp.asc()).all()
    
    lines = []
    for h in history[-limit:]:
        if h.sender == "user":
            lines.append(f"User: {h.text}")
        else:
            lines.append(f"Assistant: {h.text}")
    return "\n".join(lines)


def _log_local_query_attempt(
    db: Session,
    conversation_id: int,
    user_email: str,
    question: str,
    status: str,
    generated_sql: str = None,
    safe_sql: str = None,
    error_detail: str = None,
    row_count: int = None
):
    try:
        log_entry = ecm.LocalQueryLog(
            conversation_id=conversation_id,
            user_email=user_email,
            question=question,
            status=status,
            generated_sql=generated_sql,
            safe_sql=safe_sql,
            error_detail=error_detail,
            row_count=row_count
        )
        db.add(log_entry)
        db.commit()
    except Exception as e:
        db.rollback()

        

def _render_local_schema_context() -> str:
    lines = ["You are querying a PostgreSQL database named `globaltech_ecommerce` with this schema:\n"]
    for table_name, table in _LOCAL_SPEC["tables"].items():
        lines.append(f"TABLE {table_name}")
        if table.get("description"):
            lines.append(f"  -- {' '.join(table['description'].split())}")
        for col_name, col in table.get("columns", {}).items():
            col_type = col.get("type", "")
            note = f"  -- {col['note']}" if col.get("note") else ""
            lines.append(f"  {col_name} {col_type}{note}")
        lines.append("")
    return "\n".join(lines)

LOCAL_SCHEMA_CONTEXT = _render_local_schema_context()

# --- LOCAL HELPER FUNCTIONS ---

def _run_local_sql(sql: str) -> tuple[list[str], list[dict]]:
    with local_readonly_engine.connect() as conn:
        try:
            conn.execute(text(f"SET statement_timeout = {QUERY_TIMEOUT_SECONDS * 1000}"))
        except Exception:
            conn.rollback()
        result = conn.execute(text(sql))
        columns = list(result.keys())
        rows = [
            {col: _json_safe(val) for col, val in zip(columns, row)}
            for row in result.fetchmany(MAX_ROWS_RETURNED)
        ]
    return columns, rows


def build_local_prompt_context() -> str:
    """Assembles schema description + few-shot examples from the local YAML."""
    examples_text = "\n\n".join(
        f"Q: {ex['question']}\nSQL:\n{ex['sql'].strip()}" for ex in LOCAL_FEW_SHOT_EXAMPLES
    )
    return f"{LOCAL_SCHEMA_CONTEXT}\n\nEXAMPLE QUESTIONS AND QUERIES\n{examples_text}"


def _build_local_vocabulary() -> set[str]:
    """Pulls vocabulary strictly from the local globaltech_ecommerce tables."""
    vocab = set()
    try:
        with local_readonly_engine.connect() as conn:
            for row in conn.execute(text("SELECT DISTINCT name FROM products WHERE name IS NOT NULL")):
                for word in re.findall(r"[A-Za-z]+", str(row[0])):
                    if len(word) >= 3: vocab.add(word.lower())
            
            for row in conn.execute(text("SELECT DISTINCT name, city, country FROM customers")):
                for val in row:
                    if val:
                        for word in re.findall(r"[A-Za-z]+", str(val)):
                            if len(word) >= 3: vocab.add(word.lower())
    except Exception:
        pass
    return vocab


def correct_local_query_typos(query: str) -> str:
    """Returns a copy of `query` with likely-typo'd words swapped against local DB values."""
    vocab = _build_local_vocabulary()
    if not vocab:
        return query

    tokens = query.split()
    corrected_tokens = []
    changed = False

    for tok in tokens:
        clean = re.sub(r"[^A-Za-z]", "", tok).lower()
        if len(clean) < 3 or clean in vocab or clean in _STOPWORDS:
            corrected_tokens.append(tok)
            continue

        allowed = _max_allowed_distance(len(clean))
        best_word = None
        best_distance = None
        for word in vocab:
            if abs(len(word) - len(clean)) > allowed:
                continue
            dist = Levenshtein.distance(clean, word, score_cutoff=allowed)
            if dist <= allowed and (best_distance is None or dist < best_distance):
                best_distance = dist
                best_word = word
                if dist == 0:
                    break

        if best_word and best_word != clean:
            replacement = best_word.capitalize() if tok[:1].isupper() else best_word
            corrected_tokens.append(re.sub(r"[A-Za-z]+", replacement, tok, count=1))
            changed = True
        else:
            corrected_tokens.append(tok)

    return " ".join(corrected_tokens) if changed else query


def _get_owned_local_conversation(db: Session, conversation_id: int, user_email: str):
    convo = db.query(ecm.LocalConversation).filter(ecm.LocalConversation.id == conversation_id).first()
    if not convo or convo.user_email != user_email:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return convo

@router.post("/local/chat")
def local_chat(
    request: EcommerceChatRequest,
    http_request: Request,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    check_rate_limit(current_user, "local")

    if request.conversation_id:
        conversation = _get_owned_local_conversation(db, request.conversation_id, current_user)
    else:
        conversation = ecm.LocalConversation(
            user_email=current_user, title=request.question.strip()[:60] or "New Analysis"
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)

    history_text = _recent_local_history_text(db, conversation.id)
    llm = get_llm(request.engine)

    corrected_question = correct_local_query_typos(request.question)

    # --- Step 1: natural language question -> SQL --------------------------
    sql_prompt = SQL_SYSTEM_PROMPT.format(
        schema_context=build_local_prompt_context(), 
        history=history_text,
        question=corrected_question,
    )
    raw = llm.invoke(sql_prompt)
    raw_text = raw.content if hasattr(raw, "content") else str(raw)

    try:
        parsed = _extract_json(raw_text)
        candidate_sql = parsed["sql"]
        explanation = parsed.get("explanation", "")
    except Exception:
        _log_local_query_attempt(
            db, conversation.id, current_user, request.question,
            status="error", generated_sql=raw_text, error_detail="Model did not return valid JSON",
        )
        raise HTTPException(
            status_code=502,
            detail="The model didn't return a valid query. Try rephrasing your question.",
        )

    try:
        safe_sql = validate_and_prepare_sql(candidate_sql)
    except UnsafeSQLError as e:
        _log_local_query_attempt(
            db, conversation.id, current_user, request.question,
            status="rejected", generated_sql=candidate_sql, error_detail=str(e),
        )
        raise HTTPException(status_code=400, detail=f"Generated query was rejected for safety: {e}")

    # --- Step 2: execute against the READ-ONLY connection -------------------
    try:
        columns, rows = _run_local_sql(safe_sql) 
    except Exception as e:
        _log_local_query_attempt(
            db, conversation.id, current_user, request.question,
            status="error", generated_sql=candidate_sql, safe_sql=safe_sql, error_detail=str(e),
        )
        raise HTTPException(status_code=500, detail=f"Query failed to execute: {e}")

    _log_local_query_attempt(
        db, conversation.id, current_user, request.question,
        status="success", generated_sql=candidate_sql, safe_sql=safe_sql, row_count=len(rows),
    )

    # --- Step 3: STREAM the plain-English answer ----------------------------
    answer_prompt = ANSWER_SYSTEM_PROMPT.format(
        question=corrected_question,
        columns=columns,
        rows=json.dumps(rows[:20]),
        n=min(20, len(rows)),
    )

    conversation_id = conversation.id
    user_question = request.question

    async def generate_stream():
        full_answer = ""
        stopped_early = False
        try:
            for chunk in llm.stream(answer_prompt):
                if await http_request.is_disconnected():
                    stopped_early = True
                    break
                token = chunk.content if hasattr(chunk, "content") else str(chunk)
                if token:
                    full_answer += token
                    yield token
        except Exception as stream_error:
            yield f"\n[Error during generation: {stream_error}]"

        if stopped_early and full_answer:
            full_answer += "\n\n*(Response stopped by user)*"

        meta = {
            "sql": safe_sql,
            "explanation": explanation,
            "columns": columns,
            "rows": rows,
            "conversation_id": conversation_id,
        }
        try:
            yield f"{ECOM_META_MARKER}{json.dumps(meta)}"
        except Exception:
            pass

        try:
            with SessionLocal() as save_db:
                save_db.add(ecm.LocalChatHistory(
                    conversation_id=conversation_id, user_email=current_user, sender="user", text=user_question,
                ))
                save_db.add(ecm.LocalChatHistory(
                    conversation_id=conversation_id, user_email=current_user, sender="bot", text=full_answer,
                    sql_query=safe_sql, result_preview=json.dumps(rows[:20]),
                ))
                convo_row = save_db.query(ecm.LocalConversation).filter(
                    ecm.LocalConversation.id == conversation_id
                ).first()
                if convo_row:
                    convo_row.updated_at = datetime.utcnow()
                save_db.commit()
        except Exception:
            pass 

    return StreamingResponse(generate_stream(), media_type="text/event-stream")


@router.get("/local/conversations")
def list_local_conversations(current_user: str = Depends(auth.get_current_user), db: Session = Depends(get_db)):
    convos = (
        db.query(ecm.LocalConversation)
        .filter(ecm.LocalConversation.user_email == current_user)
        .order_by(ecm.LocalConversation.updated_at.desc())
        .all()
    )
    return [{"id": c.id, "title": c.title, "updated_at": c.updated_at} for c in convos]


@router.post("/local/conversations")
def create_local_conversation(
    body: ConversationCreate,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = ecm.LocalConversation(user_email=current_user, title=body.title or "New Analysis")
    db.add(convo)
    db.commit()
    db.refresh(convo)
    return {"id": convo.id, "title": convo.title}


@router.patch("/local/conversations/{conversation_id}")
def rename_local_conversation(
    conversation_id: int,
    body: ConversationRename,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = _get_owned_local_conversation(db, conversation_id, current_user)
    convo.title = body.title.strip()[:255] or convo.title
    db.commit()
    return {"id": convo.id, "title": convo.title}


@router.delete("/local/conversations/{conversation_id}")
def delete_local_conversation(
    conversation_id: int,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = _get_owned_local_conversation(db, conversation_id, current_user)
    db.delete(convo)
    db.commit()
    return {"message": "Conversation deleted"}


@router.get("/local/history")
def get_local_history(
    conversation_id: int,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    convo = _get_owned_local_conversation(db, conversation_id, current_user)
    msgs = (
        db.query(ecm.LocalChatHistory)
        .filter(ecm.LocalChatHistory.conversation_id == convo.id)
        .order_by(ecm.LocalChatHistory.timestamp.asc())
        .all()
    )
    return [
        {
            "id": m.id,
            "sender": m.sender,
            "text": m.text,
            "sql": m.sql_query,
            "rows": json.loads(m.result_preview) if m.result_preview else None,
            "timestamp": m.timestamp,
        }
        for m in msgs
    ]


@router.get("/local/history/search")
def search_local_history(
    q: str,
    current_user: str = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    if not q or not q.strip():
        return []
    term = f"%{q.strip()}%"
    matches = (
        db.query(ecm.LocalChatHistory)
        .filter(
            ecm.LocalChatHistory.user_email == current_user,
            ecm.LocalChatHistory.text.ilike(term),
        )
        .order_by(ecm.LocalChatHistory.timestamp.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": m.id,
            "conversation_id": m.conversation_id,
            "sender": m.sender,
            "text": m.text,
            "timestamp": m.timestamp,
        }
        for m in matches
    ]