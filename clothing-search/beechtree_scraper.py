"""
Shopify Scraper for Beechtree Pakistan
Reuses the Outfitters architecture to append new products to the local database.

Run:
    python beechtree_scraper.py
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

Base.metadata.create_all(bind=engine)

BASE_URL = "https://beechtree.pk"

# Beechtree collection handles found by inspecting their category URLs.
COLLECTIONS_TO_SCRAPE = {
    "pret": ["pret"],
    "unstitched": ["unstitched"],
    "co-ords": ["co-ords"],
    "sale": ["sale"]
}

FIT_KEYWORDS = [
    "super baggy", "baggy", "balloon", "barrel", "slim cropped", "slim",
    "skinny", "relaxed", "straight", "regular", "bootcut", "tapered",
    "skater", "carrot", "flared", "loose relaxed", "loose", "boxy", "a-line"
]

HEADERS = {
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
    for i, opt in enumerate(product.get("options", [])):
        if opt.get("name", "").lower() in ["size", "sizes"]:
            return i 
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
                    brand="Beechtree", # <--- (Leave as Breakout, Diners, etc. for each specific script)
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
        # Clear ONLY Beechtree rows before re-inserting fresh ones.
        db.query(Product).filter(Product.brand == "Beechtree").delete()
        db.bulk_insert_mappings(Product, [asdict(p) for p in products])
        db.commit()
    finally:
        db.close()


def run():
    all_results: list[ScrapedProduct] = []
    for category, handles in COLLECTIONS_TO_SCRAPE.items():
        for handle in handles:
            print(f"Scraping Beechtree — {handle} ({category})...")
            results = scrape_collection(handle, category)
            print(f"  -> {len(results)} size-variants saved")
            all_results.extend(results)

    save_to_mysql(all_results)
    print(f"\nDone. {len(all_results)} total Beechtree rows saved to MySQL")
    return all_results


if __name__ == "__main__":
    run()