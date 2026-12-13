import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Goal, GoalMovement, GoalRequest, GoalUpdate } from '../models/goal.model';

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

  update(id: number, dto: GoalUpdate): Observable<Goal> {
    return this.http.put<Goal>(`${this.baseUrl}/${id}`, dto);
  }

  movements(id: number): Observable<GoalMovement[]> {
    return this.http.get<GoalMovement[]>(`${this.baseUrl}/${id}/movements`);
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
