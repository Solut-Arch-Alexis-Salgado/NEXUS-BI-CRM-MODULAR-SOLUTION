# Diagramma delle Classi UML

Questo diagramma mostra le classi principali del sistema e le loro relazioni.

```mermaid
classDiagram
    class User {
        +string id
        +string email
        +Contact[] contacts
        +Lead[] leads
        +Order[] orders
    }
    class Contact {
        +string id
        +string firstName
        +string lastName
        +string email
        +string ownerId
    }
    class Lead {
        +string id
        +string title
        +LeadStatus status
        +string ownerId
        +string contactId
    }
    class Order {
        +string id
        +OrderStatus status
        +float totalValue
        +string contactId
    }
    class Product {
        +string id
        +string sku
        +string name
    }
    class OrderLine {
        +int quantity
        +float unitPrice
    }
    class Interaction {
        +string id
        +InteractionType type
    }

    User "1" -- "*" Contact : owns
    User "1" -- "*" Lead : owns
    User "1" -- "*" Order : owns
    Contact "1" -- "*" Lead : has
    Contact "1" -- "*" Order : places
    Lead "0..1" -- "1" Order : generates
    Order "1" -- "*" OrderLine : contains
    Product "1" -- "*" OrderLine : details
    Contact "1" -- "*" Interaction : has
```