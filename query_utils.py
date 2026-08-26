"""
Lightweight typo correction for user questions before we embed them for
retrieval.

Local embedding models (like all-MiniLM-L6-v2) are decent at *semantic*
mismatches ("time off" vs "leave") but weak at literal typos ("hirin" vs
"hiring") — a garbled token just embeds nowhere near the word it was
supposed to be, so the retriever misses relevant chunks entirely. Fixing
obvious typos before retrieval meaningfully improves recall without
needing a bigger/slower model.

Approach: build a vocabulary from the words that actually appear in your
ingested policy documents (pulled straight from the vectorstore), then
fuzzy-match any query word that isn't a recognized word or common
stopword against that vocabulary, swapping it in if the match is
confident enough.
"""
import re
from rapidfuzz import process, fuzz

_vocab_cache = None

_STOPWORDS = {
    "what", "is", "are", "the", "a", "an", "how", "many", "much", "do", "does",
    "can", "i", "am", "to", "for", "of", "and", "or", "in", "on", "my", "me",
    "you", "your", "please", "about", "policy", "policies", "company",
    "this", "that", "with", "have", "has", "will", "when", "where", "who",
}


def reset_vocabulary_cache() -> None:
    """Call this after ingesting new documents so their words get picked up
    the next time a query needs correcting, instead of waiting for a
    process restart."""
    global _vocab_cache
    _vocab_cache = None


def _build_vocabulary(vectorstore) -> set:
    global _vocab_cache
    if _vocab_cache is not None:
        return _vocab_cache

    words = set()
    try:
        raw = vectorstore.get(include=["documents"])
        for doc_text in raw.get("documents", []) or []:
            words.update(w.lower() for w in re.findall(r"[A-Za-z]{4,}", doc_text))
    except Exception:
        # If the vectorstore isn't ready yet (e.g. empty collection), just
        # skip correction rather than blowing up the chat request.
        pass

    _vocab_cache = words
    return words


def correct_query_typos(query: str, vectorstore, min_score: int = 82) -> str:
    """Returns a copy of `query` with likely-typo'd words swapped for the
    closest match found in the ingested documents.

    Falls back to returning the original query untouched if the
    vocabulary can't be built, or if no word confidently matches — we'd
    rather retrieve on the literal (possibly-typo'd) query than risk
    "correcting" a word that was actually fine.
    """
    vocab = _build_vocabulary(vectorstore)
    if not vocab:
        return query

    tokens = query.split()
    corrected_tokens = []
    changed = False

    for tok in tokens:
        clean = re.sub(r"[^A-Za-z]", "", tok).lower()
        if len(clean) < 4 or clean in vocab or clean in _STOPWORDS:
            corrected_tokens.append(tok)
            continue

        match = process.extractOne(clean, vocab, scorer=fuzz.WRatio)
        if match and match[1] >= min_score and match[0] != clean:
            # Same case-sensitivity bug as ecommerce_query_utils.py: `clean`
            # is lowercased but `tok` keeps its original casing, so a literal
            # tok.replace(clean, ...) silently fails (finds no match, returns
            # tok unchanged) for any capitalized word — e.g. a typo'd proper
            # noun at the start of a sentence. Regex-replace the letter-run
            # instead, case-insensitively, preserving surrounding punctuation.
            corrected_tokens.append(re.sub(r"[A-Za-z]+", match[0], tok, count=1))
            changed = True
        else:
            corrected_tokens.append(tok)

    return " ".join(corrected_tokens) if changed else query