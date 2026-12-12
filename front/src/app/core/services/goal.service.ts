import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Goal, GoalRequest } from '../models/goal.model';

@Injectable({ providedIn: 'root' })
export class GoalService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/goals`;

  findAll(): Observable<Goal[]> {
    return this.http.get<Goal[]>(this.baseUrl);
  }

  create(dto: GoalRequest): Observable<Goal> {
    return this.http.post<Goal>(this.baseUrl, dto);
  }

  deposit(id: number, amount: number): Observable<Goal> {
    return this.http.post<Goal>(`${this.baseUrl}/${id}/deposit`, { amount });
  }

  withdraw(id: number, amount: number): Observable<Goal> {
    return this.http.post<Goal>(`${this.baseUrl}/${id}/withdraw`, { amount });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
