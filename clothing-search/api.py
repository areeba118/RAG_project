"""
Step 5.9 — the search API. Reads from MySQL (clothing_search.products,
already populated by outfitters_scraper.py), never touches a live
website — that's the whole point of scraping ahead of time (Part 3).

Run:
    pip install fastapi uvicorn
    uvicorn api:app --reload

Then test directly in a browser:
    http://127.0.0.1:8000/search?q=jeans 32 straight fit
    http://127.0.0.1:8000/search?q=jeans 32 straight fit outfitters
"""
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import and_

from clothing_database import get_db
from clothing_models import Product
from search_utils import parse_search_query

app = FastAPI(title="Clothing Search API")

# Wide open for local development — the React frontend (running on a
# different port) needs this to be allowed to call the API at all.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/search")
def search_products(q: str, db: Session = Depends(get_db)):
    filters = parse_search_query(q)
    conditions = []

    if filters["category"]:
        conditions.append(Product.category.ilike(f"%{filters['category']}%"))
    if filters["size"]:
        conditions.append(Product.size == filters["size"])
    if filters["fit"]:
        conditions.append(Product.fit.ilike(f"%{filters['fit']}%"))
    if filters["brand"]:
        conditions.append(Product.brand.ilike(f"%{filters['brand']}%"))

    query = db.query(Product)
    if conditions:
        query = query.filter(and_(*conditions))

    results = query.limit(100).all()

    # Group by brand so the frontend can show one section per brand
    # (Step 5.10) — right now this will only ever contain "Outfitters",
    # but the shape is already ready for brand #2, #3, etc.
    grouped: dict[str, list] = {}
    for p in results:
        grouped.setdefault(p.brand, []).append({
            "id": p.id,
            "title": p.title,
            "price": p.price,
            "currency": p.currency,
            "size": p.size,
            "fit": p.fit,
            "image_url": p.image_url,
            "product_url": p.product_url,
        })

    return {
        "query": q,
        "filters_detected": filters,
        "total_results": len(results),
        "results_by_brand": grouped,
    }


@app.get("/")
def root():
    return {"message": "Clothing Search API is running. Try /search?q=jeans 32 straight fit"}