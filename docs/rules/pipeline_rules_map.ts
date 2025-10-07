export const PIPELINE_RULES: Record<'PUSH' | 'PULL', Record<string, string[]>> = {
  PUSH: {
    NUOVI: ['QUALIFICATI'],
    QUALIFICATI: ['PROPOSTA'],
    PROPOSTA: ['QUALIFICATI', 'NEGOZIAZIONE'],
    NEGOZIAZIONE: ['PROPOSTA', 'ATTIVO', 'PERSO'],
    ATTIVO: [],
    PERSO: ['QUALIFICATI'], // eccezione per riciclo
  },
  PULL: {
    NUOVO_ORDINE: ['IN_LAVORAZIONE'],
    IN_LAVORAZIONE: ['EVASO', 'NON_EVASO'],
    EVASO: [],
    NON_EVASO: ['IN_LAVORAZIONE'], // eccezione riapertura
  },
};
