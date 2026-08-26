from sqlalchemy import Column, Integer, String, Float, DateTime
from datetime import datetime
from clothing_database import Base


class Product(Base):
    """One row per (product, size, color-variant) — same shape as the
    ScrapedProduct dataclass in outfitters_scraper.py, just persisted."""
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    brand = Column(String(100), index=True)
    title = Column(String(500))
    price = Column(Float)
    currency = Column(String(10), default="PKR")
    category = Column(String(100), index=True)
    fit = Column(String(50), index=True, nullable=True)
    size = Column(String(10), index=True, nullable=True)
    image_url = Column(String(1000), nullable=True)
    product_url = Column(String(1000), nullable=True)
    scraped_at = Column(DateTime, default=datetime.utcnow)