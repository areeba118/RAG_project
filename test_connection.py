import psycopg2

# Paste your real connection string here temporarily, just for this test.
# Delete this file after testing so the password isn't sitting in a file.
DATABASE_URL = "postgresql://postgres.kemywiobsitsbovegard:NaseemjanuarySGS01@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres"

try:
    conn = psycopg2.connect(DATABASE_URL)
    print("Connected successfully!")
    cur = conn.cursor()
    cur.execute("SELECT version();")
    print(cur.fetchone())
    cur.close()
    conn.close()
except Exception as e:
    print("Connection failed:")
    print(e)