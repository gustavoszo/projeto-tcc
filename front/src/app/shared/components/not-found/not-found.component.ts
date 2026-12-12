import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink, MatButtonModule],
  template: `
    <div class="app-empty-state">
      <h1>404</h1>
      <p>Página não encontrada.</p>
      <a mat-flat-button color="primary" routerLink="/ledger">Voltar ao início</a>
    </div>
  `,
})
export class NotFoundComponent {}
