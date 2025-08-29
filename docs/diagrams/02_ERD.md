# Diagramma Entità-Relazioni (ERD)

Questo diagramma mostra le relazioni tra le principali tabelle del database.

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
        string id PK
        string sku
        string name
    }
    Lead {
        string id PK
        string title
        string ownerId FK
        string contactId FK
    }
    Order {
        string id PK
        float totalValue
        string ownerId FK
        string contactId FK
        string generatedFromLeadId FK
    }
    OrderLine {
        string id PK
        int quantity
        string orderId FK
        string productId FK
    }
    Interaction {
        string id PK
        string type
        string ownerId FK
        string contactId FK
        string leadId FK
    }

    User ||--o{ Contact : "owns"
    User ||--o{ Lead : "owns"
    User ||--o{ Order : "owns"
    User ||--o{ Interaction : "owns"
    Contact ||--o{ Lead : "has"
    Contact ||--o{ Order : "has"
    Contact ||--o{ Interaction : "has"
    Lead ||--o{ Proposal : "has"
    Lead }o--|| Order : "generates"
    Lead ||--o{ Interaction : "has"
    Order ||--o{ OrderLine : "contains"
    Product ||--o{ OrderLine : "is"
```