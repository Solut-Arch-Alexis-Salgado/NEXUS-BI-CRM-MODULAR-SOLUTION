import pandas as pd
import os
from sqlalchemy import create_engine, text

print("🔍 INVESTIGAZIONE GAP 14.4% - Analisi Dettagliata")
print("=" * 50)

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

# Carica dati
df_cleaned = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';', low_memory=False)
print(f"Records cleaned file: {len(df_cleaned)}")

# Query database
with engine.connect() as connection:
    db_sales = pd.read_sql("SELECT * FROM fact_sales_bi LIMIT 100", connection)
    db_count = connection.execute(text("SELECT COUNT(*) FROM fact_sales_bi")).fetchone()[0]

print(f"Records importati DB: {db_count}")
print(f"Gap records: {len(df_cleaned) - db_count}")

print("\n🔍 ANALISI 1: Foreign Key Violations")
print("-" * 30)

# Check customer_uuid violations
with engine.connect() as connection:
    valid_customers = pd.read_sql("SELECT customer_uuid FROM dim_customer_bi", connection)
valid_customer_set = set(valid_customers['customer_uuid'])

df_cleaned_clean = df_cleaned.dropna(subset=['customer_uuid', 'product_uuid'])
invalid_customers = df_cleaned_clean[~df_cleaned_clean['customer_uuid'].isin(valid_customer_set)]
print(f"Records con customer_uuid invalidi: {len(invalid_customers)}")

# Check product_uuid violations  
with engine.connect() as connection:
    valid_products = pd.read_sql("SELECT product_uuid FROM dim_product_bi", connection)
valid_product_set = set(valid_products['product_uuid'])

invalid_products = df_cleaned_clean[~df_cleaned_clean['product_uuid'].isin(valid_product_set)]
print(f"Records con product_uuid invalidi: {len(invalid_products)}")

print("\n🔍 ANALISI 2: Data Quality Issues")
print("-" * 30)

# Check NULL values in required fields
null_customer = df_cleaned['customer_uuid'].isna().sum()
null_product = df_cleaned['product_uuid'].isna().sum()
null_data = df_cleaned['data'].isna().sum()

print(f"NULL customer_uuid: {null_customer}")
print(f"NULL product_uuid: {null_product}")  
print(f"NULL data: {null_data}")

# Check date format issues
try:
    pd.to_datetime(df_cleaned['data'], errors='coerce')
    date_errors = df_cleaned['data'].isna().sum()
    print(f"Date conversion errors: {date_errors}")
except:
    print("Date column format issues detected")

print("\n🔍 ANALISI 3: Constraint Violations")
print("-" * 30)

# Check for negative values
negative_qty = (df_cleaned['quantita'] < 0).sum()
zero_qty = (df_cleaned['quantita'] == 0).sum()
print(f"Quantità negative: {negative_qty}")
print(f"Quantità zero: {zero_qty}")

# Check extreme outliers that might be rejected
extreme_qty = (df_cleaned['quantita'] > 10000).sum()
extreme_imp = (df_cleaned['imponibile'] > 50000).sum()
print(f"Quantità estreme >10k: {extreme_qty}")
print(f"Imponibili estremi >50k: {extreme_imp}")

print("\n📋 SUMMARY GAP ANALYSIS")
print("=" * 50)
total_issues = len(invalid_customers) + len(invalid_products) + null_customer + null_product
print(f"Issues identificati: {total_issues}")
print(f"Gap rimanente non spiegato: {len(df_cleaned) - db_count - total_issues}")
