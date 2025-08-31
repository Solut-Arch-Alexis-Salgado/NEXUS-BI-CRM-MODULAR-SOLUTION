# Diagramma di Sequenza UML

Questo diagramma mostra la sequenza di interazioni per creare un nuovo contatto.

```mermaid
sequenceDiagram
    participant User as Utente
    participant Frontend as Front-End (SvelteKit)
    participant API as Core API (FastAPI)
    participant DB as Database (PostgreSQL)

    User->>Frontend: Inserisce i dati del nuovo contatto e clicca "Salva"
    Frontend->>API: POST /contacts (con Token di Autenticazione)
    
    activate API
    API->>API: get_current_user(token)
    note right of API: Decodifica il Token e verifica l'utente
    API->>DB: SELECT * FROM "User" WHERE email = ...
    DB-->>API: Dati dell'Utente
    
    API->>DB: INSERT INTO "Contact" (dati, ownerId)
    DB-->>API: Nuovo Contatto con ID
    API-->>Frontend: 201 Created (con i dati del nuovo contatto)
    deactivate API
    
    Frontend->>User: Mostra messaggio di successo