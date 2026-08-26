"""
One-off script: populates globaltech_ecommerce with realistic demo data
so the analytics chatbot has something non-trivial to answer questions
about (revenue trends, category comparisons, top customers, etc.).

Run once: python seed_ecommerce.py
Requires: pip install faker
Safe to re-run — it skips any table that already has rows.
"""
import calendar
import random
from datetime import datetime, timedelta
from faker import Faker

from dotenv import load_dotenv
load_dotenv()   

from ecommerce_database import SessionLocal, engine
import ecommerce_models as m

fake = Faker()
random.seed(42)
Faker.seed(42)

m.Base.metadata.create_all(bind=engine)

db = SessionLocal()

CATEGORY_TREE = {
    "Electronics": ["Laptops", "Phones", "Audio"],
    "Home & Kitchen": ["Cookware", "Furniture"],
    "Apparel": ["Men", "Women", "Kids"],
    "Sports": ["Fitness", "Outdoor"],
}

# A small fixed pool instead of Faker's full ~250-country universe.
# Spreading 300 customers across 250 countries leaves 1-2 customers per
# country, which makes "revenue by country" queries come back as noise.
# A handful of realistic markets gives groups big enough to compare.
COUNTRY_POOL = [
    "United States", "United Kingdom", "Germany", "France", "Canada",
    "Australia", "India", "Brazil", "Japan", "United Arab Emirates",
]

# Gives each country a "favorite" top-level category, applied as a
# WEIGHTED preference (not an absolute rule) during order-item generation
# below — so "top category by country" surfaces a real, explainable
# pattern instead of a coin flip, while every country still buys
# everything sometimes.
COUNTRY_CATEGORY_AFFINITY = {
    "United States": "Electronics",
    "United Kingdom": "Apparel",
    "Germany": "Home & Kitchen",
    "France": "Apparel",
    "Canada": "Sports",
    "Australia": "Sports",
    "India": "Electronics",
    "Brazil": "Apparel",
    "Japan": "Electronics",
    "United Arab Emirates": "Home & Kitchen",
}


def seed_categories():
    if db.query(m.Category).first():
        print("Categories already exist — skipping.")
        return
    for parent_name, children in CATEGORY_TREE.items():
        parent = m.Category(name=parent_name)
        db.add(parent)
        db.flush()  # get parent.id before inserting children
        for child_name in children:
            db.add(m.Category(name=child_name, parent_category_id=parent.id))
    db.commit()
    print(f"Seeded {db.query(m.Category).count()} categories.")


# Faker's catch_phrase() generates fake corporate mission-statement text
# ("Multi-lateral cohesive hub") — great for a startup's tagline, useless
# as a product name. This builds names per LEAF category instead: an
# adjective + a category-appropriate noun, so "Laptops" reads like laptops
# and "Cookware" reads like cookware, rather than one generic buzzword pool.
PRODUCT_NAME_PARTS = {
    "Laptops": (
        ["Ultra-Slim", "14-inch", "15.6-inch", "High-Performance", "Lightweight",
         "Business", "Touchscreen", "Convertible 2-in-1"],
        ["Laptop", "Notebook", "Ultrabook", "Chromebook"],
    ),
    "Phones": (
        ["5G", "Dual-SIM", "Flagship", "Compact", "Rugged", "Budget",
         "Foldable", "Triple-Camera"],
        ["Smartphone", "Phone", "Handset"],
    ),
    "Audio": (
        ["Wireless", "Noise-Cancelling", "True Wireless", "Over-Ear",
         "In-Ear", "Bluetooth", "Studio", "Portable"],
        ["Headphones", "Earbuds", "Speaker", "Soundbar"],
    ),
    "Cookware": (
        ["Non-Stick", "Stainless Steel", "Cast Iron", "Ceramic-Coated",
         "10-Piece", "Copper-Bottom", "Induction-Ready"],
        ["Cookware Set", "Frying Pan", "Saucepan", "Stockpot", "Skillet"],
    ),
    "Furniture": (
        ["Modern", "Mid-Century", "Compact", "Adjustable", "Solid Wood",
         "Ergonomic", "Foldable"],
        ["Office Chair", "Coffee Table", "Bookshelf", "Sofa", "Desk", "Bed Frame"],
    ),
    "Men": (
        ["Slim-Fit", "Classic", "Lightweight", "Water-Resistant", "Cotton",
         "Athletic", "Relaxed-Fit"],
        ["Jacket", "T-Shirt", "Jeans", "Hoodie", "Chinos", "Polo Shirt"],
    ),
    "Women": (
        ["Slim-Fit", "Classic", "Lightweight", "Floral", "Cotton",
         "High-Waisted", "Relaxed-Fit"],
        ["Dress", "Blouse", "Leggings", "Cardigan", "Jeans", "Jumpsuit"],
    ),
    "Kids": (
        ["Cotton", "Machine-Washable", "Graphic", "Warm", "Lightweight",
         "Reversible"],
        ["T-Shirt", "Hoodie", "Jacket", "Pajama Set", "Sneakers"],
    ),
    "Fitness": (
        ["Adjustable", "Foldable", "Compact", "Heavy-Duty", "Non-Slip",
         "Digital"],
        ["Dumbbell Set", "Yoga Mat", "Resistance Bands", "Treadmill",
         "Exercise Bike", "Jump Rope"],
    ),
    "Outdoor": (
        ["Waterproof", "4-Person", "Lightweight", "Insulated", "Portable",
         "All-Season"],
        ["Tent", "Sleeping Bag", "Backpack", "Camping Chair", "Cooler",
         "Hiking Poles"],
    ),
}


def _generate_product_name(category_name: str) -> str:
    """Builds a realistic "<Adjective> <Noun>" product name for the given
    leaf category, falling back to a generic pool if a category is ever
    added to CATEGORY_TREE without a matching entry above."""
    adjectives, nouns = PRODUCT_NAME_PARTS.get(
        category_name, (["Premium", "Standard", "Deluxe"], ["Item", "Product"])
    )
    return f"{random.choice(adjectives)} {random.choice(nouns)}"


def seed_products(n=60):
    if db.query(m.Product).first():
        print("Products already exist — skipping.")
        return
    leaf_categories = db.query(m.Category).filter(m.Category.parent_category_id.isnot(None)).all()

    # Adjective/noun combos repeat fast within a single category's small word
    # pool (e.g. Audio only has ~8x4 = 32 combos) — track what's already been
    # used per category so two "Wireless Headphones" rows don't slip in
    # side by side, falling back to appending a short variant tag once a
    # category's combos run low rather than looping forever.
    used_names_by_category = {}

    for _ in range(n):
        category = random.choice(leaf_categories)
        used = used_names_by_category.setdefault(category.id, set())

        name = _generate_product_name(category.name)
        attempts = 0
        while name in used and attempts < 10:
            name = _generate_product_name(category.name)
            attempts += 1
        if name in used:
            name = f"{name} ({random.choice(['Pro', 'Plus', 'Lite', 'V2', 'Max'])})"
        used.add(name)

        cost = round(random.uniform(5, 400), 2)
        db.add(m.Product(
            name=name,
            category_id=category.id,
            cost=cost,
            price=round(cost * random.uniform(1.3, 2.5), 2),
            stock_qty=random.randint(0, 500),
            created_at=fake.date_time_between(start_date="-2y", end_date="-3M"),
        ))
    db.commit()
    print(f"Seeded {db.query(m.Product).count()} products.")


def seed_customers(n=300):
    if db.query(m.Customer).first():
        print("Customers already exist — skipping.")
        return
    for _ in range(n):
        db.add(m.Customer(
            name=fake.name(),
            email=fake.unique.email(),
            city=fake.city(),
            country=random.choice(COUNTRY_POOL),
            signup_date=fake.date_time_between(start_date="-2y", end_date="now"),
        ))
    db.commit()
    print(f"Seeded {db.query(m.Customer).count()} customers.")


def _seasonal_order_date():
    """Real e-commerce order volume isn't flat across the year — it trends
    upward with business growth and spikes hard around Nov/Dec (holiday
    shopping). Weighting month selection this way is what makes "Q1 vs Q2
    revenue" or "holiday vs rest of year" questions actually show a
    meaningful difference, instead of every quarter landing within noise
    of every other quarter.
    """
    now = datetime.utcnow()
    months_back = list(range(11, -1, -1))  # 11 months ago ... this month
    candidate_months = [now - timedelta(days=30 * m) for m in months_back]

    weights = []
    for months_ago, month_date in zip(months_back, candidate_months):
        weight = 1 + (11 - months_ago) * 0.15  # gentle month-over-month growth
        if month_date.month in (11, 12):
            weight *= 2.2  # holiday spike
        weights.append(weight)

    chosen = random.choices(candidate_months, weights=weights, k=1)[0]
    last_day = calendar.monthrange(chosen.year, chosen.month)[1]
    day = random.randint(1, last_day)
    order_date = datetime(chosen.year, chosen.month, day, random.randint(0, 23), random.randint(0, 59))
    return min(order_date, now)  # never generate a future date


def seed_orders(n=1200):
   if db.query(m.Order).first():
        print("Orders already exist — skipping.")
        return
   customers = db.query(m.Customer).all()
   products = db.query(m.Product).all()
   categories = db.query(m.Category).all()
   cat_by_id = {c.id: c for c in categories}

   def top_level_name(leaf_category_id):
        leaf = cat_by_id[leaf_category_id]
        parent = cat_by_id[leaf.parent_category_id] if leaf.parent_category_id else leaf
        return parent.name

   products_by_top_category = {}
   for p in products:
        products_by_top_category.setdefault(top_level_name(p.category_id), []).append(p)

    # Weighted so most orders complete normally, a minority cancel/refund —
    # gives the "status = 'completed'" filter in the semantic layer something
    # real to demonstrate.
   statuses = ["completed"] * 8 + ["cancelled"] + ["refunded"]

   for _ in range(n):
        customer = random.choice(customers)
        order = m.Order(
            customer_id=customer.id,
            status=random.choice(statuses),
            order_date=_seasonal_order_date(),
        )
        db.add(order)
        db.flush()

        affinity_category = COUNTRY_CATEGORY_AFFINITY.get(customer.country)
        affinity_products = products_by_top_category.get(affinity_category) if affinity_category else None

        for _ in range(random.randint(1, 4)):
            # 65% chance to buy from this customer's country's "favorite"
            # category, 35% chance to buy anything — keeps the affinity
            # visible in aggregate without making every customer predictable.
            if affinity_products and random.random() < 0.65:
                product = random.choice(affinity_products)
            else:
                product = random.choice(products)
            db.add(m.OrderItem(
                order_id=order.id,
                product_id=product.id,
                quantity=random.randint(1, 3),
                unit_price=product.price,  # price captured at time of sale
            ))
   db.commit()
   print(f"Seeded {db.query(m.Order).count()} orders / {db.query(m.OrderItem).count()} order items.")


def seed_reviews(n=800):
    if db.query(m.Review).first():
        print("Reviews already exist — skipping.")
        return
    customer_ids = [c.id for c in db.query(m.Customer.id).all()]
    product_ids = [p.id for p in db.query(m.Product.id).all()]
    # Skew toward positive ratings, like real e-commerce review distributions.
    rating_weights = [5] * 45 + [4] * 30 + [3] * 15 + [2] * 6 + [1] * 4

    for _ in range(n):
        db.add(m.Review(
            product_id=random.choice(product_ids),
            customer_id=random.choice(customer_ids),
            rating=random.choice(rating_weights),
            text=fake.sentence(nb_words=12) if random.random() > 0.3 else None,
            created_at=fake.date_time_between(start_date="-1y", end_date="now"),
        ))
    db.commit()
    print(f"Seeded {db.query(m.Review).count()} reviews.")


if __name__ == "__main__":
    seed_categories()
    seed_products()
    seed_customers()
    seed_orders()
    seed_reviews()
    db.close()
    print("Done.")