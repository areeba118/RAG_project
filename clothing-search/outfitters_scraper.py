"""
Step 5.3/5.4 implementation for Outfitters — the FIRST brand in your
"pick one brand, get it fully working end to end" plan (Part 7, step 1).

Outfitters runs on Shopify. Every Shopify store publishes its full
product catalog as free, public JSON at:

    https://<store>/collections/<collection-handle>/products.json

No login, no API key, no HTML parsing needed. Confirmed by inspecting
https://outfitters.com.pk/collections/men-jeans-sale directly.

Run:
    pip install requests
    python outfitters_scraper.py
"""
import re
import time
import requests
from dataclasses import dataclass, asdict

from dotenv import load_dotenv
load_dotenv()

from clothing_database import engine, SessionLocal, Base
import clothing_models  # noqa: F401 — registers the Product table on Base
from clothing_models import Product

Base.metadata.create_all(bind=engine)  # creates the `products` table if it doesn't exist yet

BASE_URL = "https://outfitters.com.pk"

# Real collection handles found by inspecting the site's own category menu.
# Add more (e.g. "men-t-shirts", "women-t-shirts") once this works.
COLLECTIONS_TO_SCRAPE = {
    "jeans": ["men-denim-collection", "women-denim-collection"],
}

FIT_KEYWORDS = [
    "super baggy", "baggy", "balloon", "barrel", "slim cropped", "slim",
    "skinny", "relaxed", "straight", "regular", "bootcut", "tapered",
    "skater", "carrot", "flared", "loose relaxed", "loose",
]

HEADERS = {
    # Identify honestly, per Part 2 of the guide — not pretending to be
    # a real browser doing something else.
    "User-Agent": "Mozilla/5.0 (student project; educational scraper)"
}


@dataclass
class ScrapedProduct:
    brand: str
    title: str
    price: float
    currency: str
    category: str
    fit: str | None
    size: str | None
    image_url: str | None
    product_url: str | None


def extract_fit(title: str) -> str | None:
    lowered = title.lower()
    for fit in FIT_KEYWORDS:
        if fit in lowered:
            return fit
    return None


def find_size_option_index(product: dict) -> int | None:
    """Shopify products have an 'options' list like
    [{'name': 'Size', ...}, {'name': 'Color', ...}] — order varies per
    product, so look up which option slot ('option1'/'option2'/'option3'
    on each variant) actually holds the size, instead of assuming it's
    always first."""
    for i, opt in enumerate(product.get("options", [])):
        if opt.get("name", "").lower() == "size":
            return i  # 0 -> option1, 1 -> option2, 2 -> option3
    return None


def fetch_collection_page(collection_handle: str, page: int, limit: int = 250) -> list[dict]:
    url = f"{BASE_URL}/collections/{collection_handle}/products.json"
    params = {"limit": limit, "page": page}
    response = requests.get(url, params=params, headers=HEADERS, timeout=15)
    response.raise_for_status()
    return response.json().get("products", [])


# Add this limit at the top of your files, right below BASE_URL
MAX_PRODUCTS_PER_COLLECTION = 15 

def scrape_collection(collection_handle: str, category: str) -> list[ScrapedProduct]:
    all_products: list[ScrapedProduct] = []
    page = 1
    products_processed = 0  # <--- NEW: Tracker for our speed limit

    while True:
        raw_products = fetch_collection_page(collection_handle, page)
        if not raw_products:
            break

        for product in raw_products:
            # <--- NEW: Stop if we hit our limit
            if products_processed >= MAX_PRODUCTS_PER_COLLECTION:
                break 

            fit = extract_fit(product.get("title", ""))
            size_idx = find_size_option_index(product)
            variants = product.get("variants", [])
            if not variants:
                continue

            for variant in variants:
                if not variant.get("available"):
                    continue  

                size = None
                if size_idx is not None:
                    size = variant.get(f"option{size_idx + 1}")

                images = product.get("images", [])
                
                # IMPORTANT: Keep the correct brand name here depending on the file!
                all_products.append(ScrapedProduct(
                    brand="Outfitters", # <--- (Leave as Breakout, Diners, etc. for each specific script)
                    title=product.get("title", ""),
                    price=float(variant.get("price", 0)),
                    currency="PKR",
                    category=category,
                    fit=fit,
                    size=size,
                    image_url=images[0]["src"] if images else None,
                    product_url=f"{BASE_URL}/products/{product.get('handle')}",
                ))
            
            products_processed += 1 # <--- NEW: Count this product as processed

        # <--- NEW: Break the pagination loop if limit is reached
        if products_processed >= MAX_PRODUCTS_PER_COLLECTION:
            print(f"  Reached limit of {MAX_PRODUCTS_PER_COLLECTION} products for {collection_handle}.")
            break

        print(f"  Page {page} processed.")
        page += 1
        time.sleep(1)  

    return all_products
def save_to_mysql(products: list[ScrapedProduct]) -> None:
    db = SessionLocal()
    try:
        # Clear old Outfitters rows before re-inserting fresh ones, so
        # re-running this script doesn't pile up duplicates (Part 6
        # pitfall in the guide) — same "delete then insert" pattern
        # ecommerce_import.py uses for its bulk replace mode.
        db.query(Product).filter(Product.brand == "Outfitters").delete()
        db.bulk_insert_mappings(Product, [asdict(p) for p in products])
        db.commit()
    finally:
        db.close()


def run():
    all_results: list[ScrapedProduct] = []
    for category, handles in COLLECTIONS_TO_SCRAPE.items():
        for handle in handles:
            print(f"Scraping Outfitters — {handle} ({category})...")
            results = scrape_collection(handle, category)
            print(f"  -> {len(results)} size-variants saved")
            all_results.extend(results)

    save_to_mysql(all_results)
    print(f"\nDone. {len(all_results)} total rows saved to MySQL (clothing_search.products)")
    return all_results


def demo_search(size: str, fit: str):
    """Mirrors backend/search_utils.py from the full guide — a quick
    sanity check that filtering actually works before you wire up FastAPI."""
    db = SessionLocal()
    try:
        rows = (
            db.query(Product)
            .filter(Product.brand == "Outfitters", Product.size == size, Product.fit.ilike(f"%{fit}%"))
            .limit(10)
            .all()
        )
    finally:
        db.close()

    print(f"\nSearch demo: size={size}, fit={fit} -> {len(rows)} matches (showing up to 10)")
    for r in rows:
        print(f"  {r.title} | size {r.size} | {r.fit} | PKR {r.price}")


if __name__ == "__main__":
    run()
    demo_search(size="32", fit="straight")