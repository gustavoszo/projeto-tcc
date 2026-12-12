/** Espelha o ErrorMessage retornado pelo GlobalExceptionHandler da API. */
export interface ApiError {
  path?: string;
  method?: string;
  status?: number;
  statusText?: string;
  message?: string;
  errors?: Record<string, string>;
}
