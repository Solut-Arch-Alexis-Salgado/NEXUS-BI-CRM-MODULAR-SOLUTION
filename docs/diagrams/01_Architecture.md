# Diagramma dell'Architettura di Sistema
```mermaid
graph TD
    subgraph "Infrastruttura Cloud (Hetzner)"
        subgraph "Docker Environment"
            A["Frontend - SvelteKit"] -->|"API Calls (HTTPS)"| B{"NEXUS-CRM Core API (FastAPI)"};
            B --> C["Database (PostgreSQL)"];
            B --> D["Microservizio Percorsi"];
        end
    end
    subgraph "Punti di Contatto (Inputs)"
      U["Azione Agente (Push)"] --> B;
      P["Chiamata Cliente (Pull)"] --> B;
      W["Ordine E-commerce (Pull)"] --> B;
    end
    subgraph "Servizi Esterni (per Analisi)"
        F["TSvapo E-commerce DB"]
        G["Google Analytics"]
        H["SerpBear"]
    end
    subgraph "Data Analytics Layer (Futuro)"
        J["Data Warehouse"]
    end
    C -->|ETL| J;
    F -->|ETL| J;
    G -->|API| J;
    H -->|API| J;
````
