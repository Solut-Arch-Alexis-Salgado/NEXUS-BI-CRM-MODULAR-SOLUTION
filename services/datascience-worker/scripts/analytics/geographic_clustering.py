import pandas as pd
import numpy as np
from sklearn.cluster import KMeans
from sqlalchemy import create_engine, text
import os

class GeographicClustering:
    def __init__(self):
        self.database_url = os.getenv('DATABASE_URL')
        self.engine = create_engine(self.database_url)
        
    def cluster_customers(self, n_clusters=5):
        """Clustering geografico clienti con performance"""
        query = """
        SELECT 
            c.customer_uuid,
            c.cliente,
            c.latitudine::float as lat,
            c.longitudine::float as lon,
            c.superficie_kmq::float as area_km2,
            c.citta,
            c.provincia,
            c.regione,
            COALESCE(SUM(f.imponibile), 0) as total_revenue,
            COALESCE(COUNT(f.id), 0) as total_orders
        FROM dim_customer_bi c
        LEFT JOIN fact_sales_bi f ON c.customer_uuid = f.customer_uuid
        WHERE c.latitudine IS NOT NULL 
        AND c.longitudine IS NOT NULL
        GROUP BY c.customer_uuid, c.cliente, c.latitudine, c.longitudine, 
                 c.superficie_kmq, c.citta, c.provincia, c.regione
        """
        
        df = pd.read_sql(query, self.engine)
        print(f"Clienti con coordinate: {len(df)}")
        
        # Prepara features per clustering
        geo_features = df[['lat', 'lon']].copy()
        
        # K-means clustering
        kmeans = KMeans(n_clusters=n_clusters, random_state=42)
        df['cluster'] = kmeans.fit_predict(geo_features)
        
        # Analisi cluster performance
        cluster_stats = df.groupby('cluster').agg({
            'customer_uuid': 'count',
            'total_revenue': ['mean', 'sum'],
            'total_orders': ['mean', 'sum'],
            'lat': 'mean',
            'lon': 'mean',
            'regione': lambda x: x.mode().iloc[0] if len(x) > 0 else 'Mixed'
        }).round(2)
        
        cluster_stats.columns = ['customers', 'avg_revenue', 'total_revenue', 
                               'avg_orders', 'total_orders', 'center_lat', 'center_lon', 'main_region']
        
        return df, cluster_stats
        
    def save_to_database(self, df):
        """Salva risultati clustering"""
        create_table = """
        CREATE TABLE IF NOT EXISTS dim_customer_geographic (
            customer_uuid VARCHAR(255) PRIMARY KEY,
            cluster_id INTEGER,
            lat DECIMAL(10,7),
            lon DECIMAL(10,7),
            total_revenue DECIMAL(18,2),
            total_orders INTEGER,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (customer_uuid) REFERENCES dim_customer_bi(customer_uuid)
        );
        """
        
        with self.engine.connect() as connection:
            connection.execute(text(create_table))
            connection.execute(text("DELETE FROM dim_customer_geographic"))
            connection.commit()
            
        df_save = df[['customer_uuid', 'cluster', 'lat', 'lon', 'total_revenue', 'total_orders']].copy()
        df_save.columns = ['customer_uuid', 'cluster_id', 'lat', 'lon', 'total_revenue', 'total_orders']
        df_save.to_sql('dim_customer_geographic', self.engine, if_exists='append', index=False)
        
        print(f"Geographic clustering salvato per {len(df_save)} clienti")

if __name__ == "__main__":
    geo = GeographicClustering()
    df_geo, stats = geo.cluster_customers()
    geo.save_to_database(df_geo)
    
    print("\nCluster Performance:")
    print(stats)
