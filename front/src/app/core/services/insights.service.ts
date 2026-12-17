import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SILENT_ERRORS } from '../interceptors/error.interceptor';
import { environment } from '../../../environments/environment';
import { CategorySuggestion, InsightsResponse } from '../models/insights.model';

@Injectable({ providedIn: 'root' })
export class InsightsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/analytics`;

  /** Classificação de risco e despesas fora do padrão do mês (módulo analítico de IA). */
  getInsights(month: number, year: number): Observable<InsightsResponse> {
    return this.http.get<InsightsResponse>(`${this.baseUrl}/insights`, { params: { month, year } });
  }

  /** Sugere a categoria de um lançamento pela descrição (IA); falhas não geram aviso na tela. */
  suggestCategory(description: string): Observable<CategorySuggestion> {
    return this.http.post<CategorySuggestion>(
      `${this.baseUrl}/categorize`,
      { description },
      { context: new HttpContext().set(SILENT_ERRORS, true) }
    );
  }
}
