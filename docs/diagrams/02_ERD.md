# Diagramma Entità-Relazioni (ERD) - v2.1

Questo diagramma mostra la struttura normalizzata del database, allineata con lo schema `prisma` v2.1, che include le entità `Product` e `OrderLine` aggiornate.

```mermaid
erDiagram
    User {
        string id PK
        string email
        string password
    }

    Contact {
        string id PK
        string firstName
        string lastName
        string email
        string ownerId FK
    }

    Product {
        string product_uuid PK
        string nome_prodotto
        string categoria
    }

    Lead {
        string id PK
        string title
        string ownerId FK
        string contactId FK
    }

    Order {
        string id PK
        datetime orderDate
        float totalValue
        string ownerId FK
        string contactId FK
    }

    OrderLine {
        string id PK
        int quantity
        float unitPrice
        string orderId FK
        string product_uuid FK
    }

    Proposal {
        string id PK
        int version
        float value
        string ownerId FK
        string leadId FK
    }

    Visit {
        string id PK
        datetime visitDate
        string ownerId FK
        string contactId FK
    }

    Interaction {
        string id PK
        string type
        datetime date
        string ownerId FK
        string contactId FK
        string leadId FK
    }

    User ||--o{ Contact : "owns"
    User ||--o{ Lead : "owns"
    User ||--o{ Order : "owns"
    User ||--o{ Proposal : "owns"
    User ||--o{ Visit : "owns"
    User ||--o{ Interaction : "owns"
    Contact ||--o{ Lead : "has"
    Contact ||--o{ Order : "places"
    Contact ||--o{ Visit : "is_subject_of"
    Contact ||--o{ Interaction : "has"
    Lead ||--o{ Proposal : "has"
    Lead }o--|| Order : "can_generate"
    Lead ||--o{ Interaction : "relates_to"
    Order ||--|{ OrderLine : "contains"
    Product ||--o{ OrderLine : "is"