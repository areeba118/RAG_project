"""
Turns a free-text search like "jeans 32 straight fit outfitters" into
structured filters the /search endpoint can run against MySQL.

No brand mentioned -> brand filter stays None -> every brand in the table
matches. Brand mentioned -> only that brand's rows come back. This is the
whole trick behind "type outfitters and only outfitters shows up."
"""
import re

# Add each brand's name here as you scrape more of them (Part 7, step 4
# of the guide) — nothing else in this file needs to change.
KNOWN_BRANDS = ["outfitters"]

# Same fit vocabulary the scraper already tags products with
# (outfitters_scraper.py's FIT_KEYWORDS) — kept in sync so a search for
# "straight" matches what's actually stored in the `fit` column.
FIT_KEYWORDS = [
    "super baggy", "baggy", "balloon", "barrel", "slim cropped", "slim",
    "skinny", "relaxed", "straight", "regular", "bootcut", "tapered",
    "skater", "carrot", "flared", "loose relaxed", "loose",
]

CATEGORY_KEYWORDS = ["jeans"]  # extend once more categories are scraped

SIZE_REGEX = re.compile(r"\b(2[4-9]|3[0-9]|4[0-4])\b")  # waist sizes 24-44


def parse_search_query(query: str) -> dict:
    text = query.lower()

    brand = next((b for b in KNOWN_BRANDS if b in text), None)
    category = next((c for c in CATEGORY_KEYWORDS if c in text), None)

    # Check longer fit phrases first ("slim cropped" before "slim") so a
    # more specific match wins instead of a shorter substring grabbing it.
    fit = next((f for f in sorted(FIT_KEYWORDS, key=len, reverse=True) if f in text), None)

    size_match = SIZE_REGEX.search(text)
    size = size_match.group(1) if size_match else None

    return {"brand": brand, "category": category, "fit": fit, "size": size}