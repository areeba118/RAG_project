from dotenv import load_dotenv
load_dotenv()

from clothing_database import engine, Base
import clothing_models

print("Dropping all tables...")
Base.metadata.drop_all(bind=engine)

print("Recreating empty tables...")
Base.metadata.create_all(bind=engine)

print("Database wiped and ready for fresh, limited data!")