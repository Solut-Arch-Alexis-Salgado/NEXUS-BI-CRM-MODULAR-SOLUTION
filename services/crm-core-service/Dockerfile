FROM python:3.10-slim

# --- System deps needed by prisma-python's embedded Node (libatomic), plus TLS/CA ---
RUN apt-get update && apt-get install -y --no-install-recommends \
    libatomic1 \
    openssl \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Python deps first (cache-friendly)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy prisma schema first, then generate client (cache-friendly)
COPY ./prisma ./prisma/
ENV PRISMA_SCHEMA=/app/prisma/schema.prisma
RUN prisma --version || true \
 && prisma generate --schema="${PRISMA_SCHEMA}"

# Now copy the rest of the app
COPY . .

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
