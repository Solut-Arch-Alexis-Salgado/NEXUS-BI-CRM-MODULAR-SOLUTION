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

// Note: these rules are enforced in backend and frontend (Api.helpers & UI components)
// Changes here must be reflected in both places

// Example usage (in Api.helpers):
// function canTransition(pipeline: 'PUSH'|'PULL', from: string, to: string): boolean {
//   return PIPELINE_RULES[pipeline][from]?.includes(to) ?? false;
// }
