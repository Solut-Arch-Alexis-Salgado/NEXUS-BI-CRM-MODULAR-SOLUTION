# Mappe dei Processi di Business (BPMN)

## Processo 1: Sales Pipeline (Flusso PUSH)
```mermaid
graph TD
    A("Inizio: Nuovo Lead") --> B["Contatto Iniziale"];
    B --> C{"Qualificato?"};
    C -- "No" --> D["Archivia Lead (Lost)"];
    C -- "Sì" --> E["Invio Proposta"];
    E --> F["Negoziazione"];
    F -- "Accettata" --> G["Lead Vinto"];
    F -- "Rifiutata" --> D;
    G --> H(("Crea Record 'Order'"));
    D --> Z["Fine"];
    H --> Z;
```

## Processo 2: Oridine Diretto (Flusso PULL)
```mermaid
graph TD
    A(Inizio: Cliente Chiama) --> B[Crea Record 'Order'];
    B --> C{Ordine necessita Approvazione?};
    C -- "Sì" --> D[Ciclo di Approvazione];
    C -- "No" --> E[Ordine Approvato];
    D --> E;
    E --> F[Processa e Spedisci];
    F --> Z(Fine);
```