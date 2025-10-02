export interface UseStagesResult {
  isLoading: boolean;
  isError: boolean;
  stages: null;
}

export const useStages = (): UseStagesResult => ({
  isLoading: false,
  isError: false,
  stages: null,
});
