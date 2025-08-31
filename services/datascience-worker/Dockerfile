# services/datascience-worker/Dockerfile

# Usa un'immagine base Python ufficiale e leggera
FROM python:3.10-slim

# Imposta la directory di lavoro
WORKDIR /app

# Copia prima il file dei requisiti per sfruttare la cache di Docker
COPY requirements-data-science.txt .

# Installa le dipendenze
RUN pip install --no-cache-dir -r requirements-data-science.txt

# Copia il resto del codice del worker
COPY . .

# Comando di default (può essere sovrascritto da docker-compose)
# Mantiene il container in esecuzione per permettere comandi 'exec'
CMD ["tail", "-f", "/dev/null"]
