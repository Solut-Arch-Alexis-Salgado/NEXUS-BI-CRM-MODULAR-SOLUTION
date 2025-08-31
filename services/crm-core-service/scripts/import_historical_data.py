# services/crm-core-service/scripts/import_historical_data.py

import asyncio
from prisma import Prisma

# --- CONFIGURAZIONE ---
# In un progetto reale, questi percorsi verrebbero da un file di configurazione
HISTORICAL_DATA_FILE_PATH = "data/historical_data.csv" # Assumiamo un file CSV per ora
HISTORICAL_PRODUCTS_FILE_PATH = "data/historical_products.csv"

async def main() -> None:
    """
    Script principale per l'importazione dei dati storici.
    1. Si connette al database.
    2. Pulisce le tabelle esistenti per evitare duplicati (solo in sviluppo!).
    3. Legge i dati storici da file esterni (es. CSV).
    4. Esegue le analisi (es. RFM) sui dati.
    5. Trasforma i dati per adattarli al nostro nuovo schema.
    6. Carica i dati trasformati nel database di NEXUS-CRM.
    """
    print("Avvio dello script di importazione dati storici...")
    prisma = Prisma()
    await prisma.connect()

    try:
        # --- PASSO 1: Pulizia (da usare con cautela) ---
        print("Pulizia delle tabelle esistenti...")
        # In un ambiente di sviluppo, potremmo voler cancellare i dati vecchi prima di ogni import
        # await prisma.contact.delete_many()
        # await prisma.product.delete_many()
        # ... e così via per le altre tabelle

        # --- PASSO 2: Caricamento Prodotti ---
        print("Importazione del catalogo prodotti...")
        # Qui inseriremo la logica per leggere il CSV dei prodotti e caricarli

        # --- PASSO 3: Caricamento Contatti e Ordini ---
        print("Importazione contatti, ordini e analisi RFM...")
        # Qui inseriremo la logica per:
        # 1. Leggere il CSV con lo storico vendite
        # 2. Eseguire la classificazione RFM
        # 3. Creare i record Contact, Order, OrderLine nel nostro DB

        print("Importazione completata con successo!")

    except Exception as e:
        print(f"Errore durante l'importazione: {e}")
    finally:
        if prisma.is_connected():
            await prisma.disconnect()
            print("Disconnesso dal database.")


if __name__ == "__main__":
    asyncio.run(main())