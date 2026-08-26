"""
Lightweight typo correction for e-commerce analytics questions, mirroring
query_utils.py's approach for the policy chatbot.

Text-to-SQL is especially sensitive to name typos because the LLM
usually generates an exact-match WHERE clause (WHERE name = '...').
A single misspelled letter ("Lupez" for "Lopez") then silently returns
zero rows — technically correct SQL, but not what the user meant.

Approach: build a vocabulary from the actual customer names, product
names, cities, and countries in the e-commerce database, then fuzzy-
match any query word that isn't already a recognized word or common
stopword against that vocabulary, swapping it in if confident enough.
This runs BEFORE the SQL-generation prompt, so the LLM sees
"Paul Lopez" instead of "Paul Lupez" in the first place.
"""
import re
from rapidfuzz.distance import Levenshtein  
from sqlalchemy import text

from ecommerce_database import readonly_engine

_vocab_cache = None

_STOPWORDS = {
    "what", "is", "are", "the", "a", "an", "how", "many", "much", "do", "does",
    "can", "i", "am", "to", "for", "of", "and", "or", "in", "on", "my", "me",
    "you", "your", "please", "show", "give", "with", "their", "order", "items",
    "orders", "revenue", "customer", "customers", "product", "products",
    "review", "reviews", "total", "number", "by", "last", "this", "that",
    "have", "has", "will", "when", "where", "who", "top", "best", "namwe",
}


def reset_ecommerce_vocabulary_cache() -> None:
    """Call after any write to customers/products (import, admin edit)
    so new/changed names get picked up on the next question instead of
    waiting for a process restart."""
    global _vocab_cache
    _vocab_cache = None


def _build_vocabulary() -> set:
    global _vocab_cache
    if _vocab_cache is not None:
        return _vocab_cache

    words = set()
    try:
        with readonly_engine.connect() as conn:
            for query in (
                "SELECT name FROM customers",
                "SELECT city FROM customers",
                "SELECT country FROM customers",
                "SELECT name FROM products",
            ):
                for (value,) in conn.execute(text(query)).fetchall():
                    if not value:
                        continue
                    words.update(w.lower() for w in re.findall(r"[A-Za-z]{2,}", str(value)))
    except Exception:
        # DB unreachable / tables empty — skip correction rather than
        # blowing up the chat request.
        pass

    _vocab_cache = words
    return words


def _max_allowed_distance(word_len: int) -> int:
    """How many single-character edits (insert/delete/substitute) count as
    'probably a typo' for a word of this length.

    A PERCENTAGE similarity score (what the previous version used) is
    unreliable on short words: a single substituted letter in a 4-letter
    word like "Hurt" -> "Hart" only scores ~75% similar, which is well
    below any reasonable cutoff — so the correction silently never fires
    for exactly the short, common names where typos are most likely.
    Raw edit distance, scaled by word length, doesn't have that problem:
    "Hurt" is edit-distance 1 from "Hart" regardless of word length, and
    1 edit is *always* worth correcting.
    """
    if word_len <= 5:
        return 1   # e.g. Hart/Hurt, Lopez/Lupez (well, 5-6 — see band below)
    if word_len <= 9:
        return 2
    return 3


def correct_ecommerce_query_typos(query: str) -> str:
    """
    Bypassed: Typo correction is now handled dynamically by the LLM and SQL 
    wildcards (LIKE '%...%') to prevent standard English vocabulary (like "order" 
    or "items") from being incorrectly mapped to database entities.
    """
    return query