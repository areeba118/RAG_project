"""
Warehouse-style schema for the e-commerce analytics agent.

Deliberately a simple star schema: order_items is the fact table
(quantity, unit_price), everything else is a dimension. Almost every
business metric (revenue, AOV, best-sellers, category performance) is
computable by joining order_items outward — which is also what the
semantic layer's example queries lean on. Keeping it simple here makes
the text-to-SQL agent's job much easier than a fully normalized schema
would.
"""
from sqlalchemy import Column, Integer, String, Numeric, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from ecommerce_database import EcommerceBase as Base


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), unique=True, nullable=False)
    parent_category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)

    parent = relationship("Category", remote_side=[id])
    products = relationship("Product", back_populates="category")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id"), index=True)
    price = Column(Numeric(10, 2), nullable=False)   # CURRENT list price
    cost = Column(Numeric(10, 2), nullable=False)     # for margin questions
    stock_qty = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    category = relationship("Category", back_populates="products")
    order_items = relationship("OrderItem", back_populates="product")
    reviews = relationship("Review", back_populates="product")


class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, index=True)
    city = Column(String(120))
    country = Column(String(120))
    signup_date = Column(DateTime, default=datetime.utcnow)

    orders = relationship("Order", back_populates="customer")
    reviews = relationship("Review", back_populates="customer")


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), index=True)
    status = Column(String(30), default="completed")  # completed | cancelled | refunded | pending
    order_date = Column(DateTime, default=datetime.utcnow, index=True)

    customer = relationship("Customer", back_populates="orders")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    """Fact table. quantity * unit_price = line revenue.

    unit_price is captured AT TIME OF SALE (not a live join to
    products.price) so historical revenue stays correct even after a
    product's price changes later. This distinction is called out
    explicitly in the semantic layer — it's a classic text-to-SQL trap.
    """
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), index=True)
    product_id = Column(Integer, ForeignKey("products.id"), index=True)
    quantity = Column(Integer, nullable=False)
    unit_price = Column(Numeric(10, 2), nullable=False)

    order = relationship("Order", back_populates="items")
    product = relationship("Product", back_populates="order_items")


class Review(Base):
    """Customer product reviews.

    This is the one table in the schema that rewards judgment over pure
    aggregation — a question like "which products have declining ratings"
    needs the agent to reason about a trend over `created_at`, not just
    run AVG(rating). Good test case for how far the text-to-SQL agent can
    go beyond canned metric formulas.
    """
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), index=True)
    rating = Column(Integer, nullable=False)  # 1-5, enforced at seed/app layer
    text = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    product = relationship("Product", back_populates="reviews")
    customer = relationship("Customer", back_populates="reviews")




