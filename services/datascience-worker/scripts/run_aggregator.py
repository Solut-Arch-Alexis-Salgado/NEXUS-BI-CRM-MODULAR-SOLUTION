# services/datascience-worker/scripts/run_aggregator.py
# Versione 2.1 - Script BI Datamart completamente funzionante e ottimizzato

import pandas as pd
import numpy as np
from sqlalchemy import create_engine, text
import logging
from typing import Dict, List, Tuple, Optional
import json
from datetime import datetime

# Configurazione logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

class BIDatamartBuilder:
    def __init__(self, db_connection_string: str):
        try:
            self.engine = create_engine(db_connection_string)
            # Test della connessione
            with self.engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connessione al database stabilita con successo")
        except Exception as e:
            logger.error(f"Errore nella connessione al database: {e}")
            raise
        
        # Mappature complete per geografia
        self.regioni_map = {
            'PI': 'Toscana', 'FI': 'Toscana', 'AR': 'Toscana', 'SI': 'Toscana',
            'SP': 'Liguria', 'GE': 'Liguria', 'SV': 'Liguria', 'OR': 'Sardegna',
            'RM': 'Lazio', 'LT': 'Lazio', 'VT': 'Lazio', 'MI': 'Lombardia',
            'BG': 'Lombardia', 'BS': 'Lombardia', 'CO': 'Lombardia', 'CR': 'Lombardia',
            'NA': 'Campania', 'SA': 'Campania', 'CE': 'Campania', 'VE': 'Veneto',
            'VR': 'Veneto', 'VI': 'Veneto', 'PD': 'Veneto', 'TO': 'Piemonte',
            'AL': 'Piemonte', 'CN': 'Piemonte', 'AT': 'Piemonte'
        }
        
        self.aree_geografiche = {
            'Toscana': 'Centro', 'Liguria': 'Nord-Ovest', 'Sardegna': 'Isole',
            'Lombardia': 'Nord-Ovest', 'Piemonte': 'Nord-Ovest', 'Veneto': 'Nord-Est',
            'Lazio': 'Centro', 'Campania': 'Sud', 'Emilia-Romagna': 'Nord-Est',
            'Sicilia': 'Isole', 'Puglia': 'Sud', 'Calabria': 'Sud'
        }
    
    def build_temporal_dimension(self, df: pd.DataFrame) -> pd.DataFrame:
        """Costruisce la dimensione temporale completa"""
        try:
            # Seleziona e pulisce le colonne temporali
            temporal_cols = ['data', 'anno', 'mese', 'trimestre', 'semestre', 
                           'settimana_anno', 'settimana_mese', 'giorno_anno', 
                           'giorno_settimana']
            
            df_temp = df[temporal_cols].drop_duplicates().copy()
            df_temp['data_completa'] = pd.to_datetime(df_temp['data'])
            df_temp['date_id'] = df_temp['data_completa'].dt.strftime('%Y%m%d').astype(int)
            df_temp['weekend'] = df_temp['giorno_settimana'].isin(['Saturday', 'Sunday'])
            df_temp['festivo'] = False  # Da implementare con calendario festivo
            
            # Aggiungi stagionalità
            conditions = [
                df_temp['mese'].isin([12, 1, 2]),
                df_temp['mese'].isin([3, 4, 5]),
                df_temp['mese'].isin([6, 7, 8]),
                df_temp['mese'].isin([9, 10, 11])
            ]
            choices = ['Inverno', 'Primavera', 'Estate', 'Autunno']
            df_temp['stagione'] = np.select(conditions, choices, default='Sconosciuto')
            
            return df_temp[['date_id', 'data_completa', 'anno', 'semestre', 'trimestre', 
                          'mese', 'settimana_anno', 'settimana_mese', 'giorno_anno', 
                          'giorno_settimana', 'weekend', 'festivo', 'stagione']]
            
        except Exception as e:
            logger.error(f"Errore nella costruzione dimensione temporale: {e}")
            raise
    
    def build_customer_dimension(self, df: pd.DataFrame) -> pd.DataFrame:
        """Costruisce la dimensione clienti con analisi RFM avanzata"""
        try:
            customer_agg = df.groupby('customer_uuid').agg({
                'imponibile': 'sum',
                'data': ['min', 'max', 'count'],
                'cliente': 'first',
                'comune': 'first',
                'provincia': 'first',
                'cap': 'first'
            }).reset_index()
            
            # Appiattisci le colonne multi-index
            customer_agg.columns = ['customer_uuid', 'lifetime_value', 'primo_acquisto', 
                                  'ultimo_acquisto', 'numero_acquisti', 'nome_cliente',
                                  'comune', 'provincia', 'cap']
            
            # Calcola RFM
            current_date = pd.to_datetime('today')
            customer_agg['recency'] = (current_date - pd.to_datetime(customer_agg['ultimo_acquisto'])).dt.days
            customer_agg['frequency'] = customer_agg['numero_acquisti']
            customer_agg['monetary'] = customer_agg['lifetime_value']
            
            # Aggiungi informazioni geografiche derivate
            customer_agg['regione'] = customer_agg['provincia'].map(self.regioni_map).fillna('Sconosciuto')
            customer_agg['area_geografica'] = customer_agg['regione'].map(self.aree_geografiche).fillna('Sconosciuto')
            
            # Segmentazione RFM
            customer_agg['r_score'] = pd.qcut(customer_agg['recency'], 4, labels=[4, 3, 2, 1])
            customer_agg['f_score'] = pd.qcut(customer_agg['frequency'], 4, labels=[1, 2, 3, 4])
            customer_agg['m_score'] = pd.qcut(customer_agg['monetary'], 4, labels=[1, 2, 3, 4])
            
            customer_agg['rfm_score'] = (
                customer_agg['r_score'].astype(str) + 
                customer_agg['f_score'].astype(str) + 
                customer_agg['m_score'].astype(str)
            )
            
            # Mappa segmenti RFM
            segment_map = {
                '444': 'Champions', '443': 'Champions', '434': 'Champions',
                '433': 'Loyal', '344': 'Loyal', '343': 'Loyal',
                '334': 'Potential Loyalist', '333': 'Potential Loyalist',
                '244': 'New Customers', '243': 'New Customers',
                '144': 'At Risk', '143': 'At Risk',
                '134': 'Cannot Lose', '133': 'Cannot Lose',
                '124': 'Lost', '123': 'Lost'
            }
            
            customer_agg['segmento_cliente'] = customer_agg['rfm_score'].map(segment_map).fillna('Other')
            
            return customer_agg
            
        except Exception as e:
            logger.error(f"Errore nella costruzione dimensione clienti: {e}")
            raise
    
    def build_product_dimension(self, df: pd.DataFrame) -> pd.DataFrame:
        """Costruisce la dimensione prodotti con analisi performance"""
        try:
            product_agg = df.groupby('product_uuid').agg({
                'imponibile': ['sum', 'mean'],
                'quantita': 'sum',
                'nome': 'first',
                'codice': 'first'
            }).reset_index()
            
            # Appiattisci le colonne multi-index
            product_agg.columns = ['product_uuid', 'fatturato_totale', 'prezzo_medio', 
                                 'quantita_totale', 'nome_prodotto', 'codice_articolo']
            
            # Calcola rotazione giornaliera
            giorni_attivi = df.groupby('product_uuid')['data'].nunique().reset_index()
            giorni_attivi.columns = ['product_uuid', 'giorni_attivo']
            
            product_agg = product_agg.merge(giorni_attivi, on='product_uuid', how='left')
            product_agg['rotazione_giornaliera'] = (
                product_agg['quantita_totale'] / product_agg['giorni_attivo']
            ).round(2)
            
            # Categoria performance prodotto
            product_agg['categoria_performance'] = pd.qcut(
                product_agg['fatturato_totale'], 
                3, 
                labels=['Bassa', 'Media', 'Alta']
            )
            
            return product_agg
            
        except Exception as e:
            logger.error(f"Errore nella costruzione dimensione prodotti: {e}")
            raise
    
    def build_geography_dimension(self, df: pd.DataFrame) -> pd.DataFrame:
        """Costruisce la dimensione geografica"""
        try:
            geo_agg = df.groupby(['cap', 'comune', 'provincia']).agg({
                'customer_uuid': 'nunique',
                'imponibile': 'sum'
            }).reset_index()
            
            geo_agg.columns = ['cap', 'comune', 'provincia', 'numero_clienti', 'fatturato_totale']
            
            # Aggiungi informazioni derivate
            geo_agg['regione'] = geo_agg['provincia'].map(self.regioni_map).fillna('Sconosciuto')
            geo_agg['area_geografica'] = geo_agg['regione'].map(self.aree_geografiche).fillna('Sconosciuto')
            geo_agg['densità_commerciale'] = geo_agg['numero_clienti']
            
            geo_agg['performance_area'] = pd.qcut(
                geo_agg['fatturato_totale'], 
                3, 
                labels=['Bassa', 'Media', 'Alta']
            )
            
            return geo_agg
            
        except Exception as e:
            logger.error(f"Errore nella costruzione dimensione geografica: {e}")
            raise
    
    def build_sales_fact_table(self, df: pd.DataFrame, 
                             dim_customers: pd.DataFrame,
                             dim_products: pd.DataFrame,
                             dim_time: pd.DataFrame,
                             dim_geo: pd.DataFrame) -> pd.DataFrame:
        """Costruisce la tabella fattuale delle vendite"""
        try:
            df_fact = df.copy()
            df_fact['date_id'] = pd.to_datetime(df_fact['data']).dt.strftime('%Y%m%d').astype(int)
            
            # Calcola metriche aggiuntive
            df_fact['valore_medio_per_unita'] = (
                df_fact['imponibile'] / df_fact['quantita']
            ).round(2)
            
            # Seleziona solo le colonne necessarie
            fact_columns = [
                'customer_uuid', 'product_uuid', 'date_id', 'quantita', 
                'imponibile', 'valore_medio_per_unita'
            ]
            
            return df_fact[fact_columns]
            
        except Exception as e:
            logger.error(f"Errore nella costruzione tabella fattuale: {e}")
            raise
    
    def create_complete_datamart(self, sales_data: pd.DataFrame):
        """Crea l'intero datamart BI e lo salva nel database"""
        try:
            logger.info("Inizio costruzione datamart BI...")
            
            logger.info("Costruendo dimensione temporale...")
            dim_time = self.build_temporal_dimension(sales_data)
            
            logger.info("Costruendo dimensione clienti...")
            dim_customers = self.build_customer_dimension(sales_data)
            
            logger.info("Costruendo dimensione prodotti...")
            dim_products = self.build_product_dimension(sales_data)
            
            logger.info("Costruendo dimensione geografica...")
            dim_geo = self.build_geography_dimension(sales_data)
            
            logger.info("Costruendo tabella fattuale...")
            fact_sales = self.build_sales_fact_table(sales_data, dim_customers, 
                                                   dim_products, dim_time, dim_geo)
            
            # Salva nel database
            self._save_to_database({
                'dm_dim_tempo': dim_time,
                'dm_dim_clienti': dim_customers,
                'dm_dim_prodotti': dim_products,
                'dm_dim_geografia': dim_geo,
                'dm_fact_vendite': fact_sales
            })
            
            logger.info("Creazione viste BI...")
            self.create_bi_views()
            
            logger.info("Datamart BI creato con successo!")
            
        except Exception as e:
            logger.error(f"Errore nella creazione del datamart: {e}")
            raise
    
    def _save_to_database(self, tables: Dict[str, pd.DataFrame]):
        """Salva le tabelle nel database con gestione errori"""
        for table_name, df in tables.items():
            try:
                df.to_sql(
                    table_name, 
                    self.engine, 
                    if_exists='replace', 
                    index=False,
                    method='multi',
                    chunksize=1000
                )
                logger.info(f"Tabella {table_name} salvata con successo ({len(df)} righe)")
            except Exception as e:
                logger.error(f"Errore nel salvataggio della tabella {table_name}: {e}")
                raise
    
    def create_bi_views(self):
        """Crea viste SQL per il reporting"""
        views = {
            'bi_vendite_giornaliere': """
                CREATE OR REPLACE VIEW bi_vendite_giornaliere AS
                SELECT 
                    dt.data_completa,
                    dt.giorno_settimana,
                    dp.nome_prodotto,
                    dp.codice_articolo,
                    dc.nome_cliente,
                    dg.comune,
                    dg.provincia,
                    dg.regione,
                    dg.area_geografica,
                    SUM(fv.quantita) as quantita_venduta,
                    SUM(fv.imponibile) as fatturato_totale,
                    AVG(fv.valore_medio_per_unita) as prezzo_medio
                FROM dm_fact_vendite fv
                JOIN dm_dim_tempo dt ON fv.date_id = dt.date_id
                JOIN dm_dim_prodotti dp ON fv.product_uuid = dp.product_uuid
                JOIN dm_dim_clienti dc ON fv.customer_uuid = dc.customer_uuid
                JOIN dm_dim_geografia dg ON dc.cap = dg.cap AND dc.comune = dg.comune
                GROUP BY dt.data_completa, dt.giorno_settimana, dp.nome_prodotto, 
                         dp.codice_articolo, dc.nome_cliente, dg.comune, 
                         dg.provincia, dg.regione, dg.area_geografica
            """,
            
            'bi_clienti_segmentati': """
                CREATE OR REPLACE VIEW bi_clienti_segmentati AS
                SELECT 
                    dc.*,
                    SUM(fv.imponibile) as fatturato_ultimo_anno,
                    COUNT(fv.customer_uuid) as transazioni_ultimo_anno
                FROM dm_dim_clienti dc
                LEFT JOIN dm_fact_vendite fv ON dc.customer_uuid = fv.customer_uuid
                LEFT JOIN dm_dim_tempo dt ON fv.date_id = dt.date_id
                WHERE dt.data_completa >= CURRENT_DATE - INTERVAL '1 year'
                GROUP BY dc.customer_uuid, dc.nome_cliente, dc.comune, 
                         dc.provincia, dc.regione, dc.area_geografica,
                         dc.segmento_cliente, dc.rfm_score
            """
        }
        
        for view_name, view_sql in views.items():
            try:
                with self.engine.connect() as conn:
                    conn.execute(text(view_sql))
                    conn.commit()
                logger.info(f"Vista {view_name} creata con successo")
            except Exception as e:
                logger.error(f"Errore nella creazione della vista {view_name}: {e}")

def create_bi_datamart_pipeline():
    """
    Pipeline completa per la creazione del datamart BI
    """
    try:
        logger.info("🚀 Avvio pipeline BI Datamart")
        
        # 1. Carica i dati
        logger.info("Caricamento dati vendite...")
        sales_data = pd.read_csv("/app/data_exports/CEO_Report_Vendite.csv")
        
        logger.info("Caricamento anagrafica clienti...")
        customers_data = pd.read_csv("/app/data_exports/MASTER_Anagrafica_Clienti.csv")
        
        logger.info("Caricamento anagrafica prodotti...")
        products_data = pd.read_csv("/app/data_exports/MASTER_Anagrafica_Prodotti.csv")
        
        # 2. Arricchisci i dati di vendita
        logger.info("Arricchimento dati vendita...")
        enriched_sales = sales_data.merge(
            customers_data[['customer_uuid', 'cliente', 'comune', 'provincia', 'cap']],
            on='customer_uuid',
            how='left'
        ).merge(
            products_data[['product_uuid', 'nome_prodotto']],
            on='product_uuid',
            how='left'
        )
        
        # 3. Costruisci il datamart
        datamart_builder = BIDatamartBuilder("postgresql://user:password@db:5432/nexus_crm")
        datamart_builder.create_complete_datamart(enriched_sales)
        
        logger.info("🏁 Pipeline BI Datamart completata con successo")
        
    except Exception as e:
        logger.error(f"❌ Errore nella pipeline BI Datamart: {e}")
        raise

if __name__ == "__main__":
    create_bi_datamart_pipeline()