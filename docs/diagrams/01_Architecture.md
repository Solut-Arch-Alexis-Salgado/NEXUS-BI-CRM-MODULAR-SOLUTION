# Diagramma dell'Architettura di Sistema (v2)

```mermaid
graph TD
    subgraph "Infrastruttura Cloud (Hetzner)"
        subgraph "Docker Environment"
            A["Frontend - SvelteKit"] -->|"API Calls (HTTPS)"| B{"NEXUS-CRM Core API (FastAPI)"};
            B --> C["Database (PostgreSQL)"];

            DSW{"Data Science Worker"} -->|Legge da| C;
            DSW -->|Scrive in| V2["Volume: data_exports"];
            V1["Volume: data_sources"] -->|Legge da| DSW;
        end
    end

    subgraph "Punti di Contatto (Inputs)"
      U["Azione Agente (Push)"] --> B;
      P["Chiamata Cliente (Pull)"] --> B;
    end

    subgraph "Fonti Dati Esterne"
        Ext1["File CSV (Anagrafiche, Storici)"] --> V1;
    end

    subgraph "Output Analitici"
        V2 --> R["Report Statistici & Grafici (.csv, .png)"];
    end

    style DSW fill:#f9f,stroke:#333,stroke-width:2px
    