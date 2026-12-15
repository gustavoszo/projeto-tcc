import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth.service';

interface Feature {
  icon: string;
  title: string;
  text: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent {
  readonly auth = inject(AuthService);

  readonly features: Feature[] = [
    {
      icon: 'receipt_long',
      title: 'Lançamentos completos',
      text: 'Registre receitas e despesas com categoria e meio de pagamento: Pix, débito, crédito, boleto e outros.',
    },
    {
      icon: 'credit_card',
      title: 'Cartão e parcelas',
      text: 'Compras no crédito podem ser parceladas. Cada parcela cai no mês certo e o que ainda vai vencer não entra no saldo.',
    },
    {
      icon: 'event_repeat',
      title: 'Pagamentos recorrentes',
      text: 'Aluguel, assinaturas e salário se repetem sozinhos todo mês, por um número de vezes ou para sempre.',
    },
    {
      icon: 'savings',
      title: 'Metas e investimentos',
      text: 'Guarde dinheiro em cofrinhos e investimentos. O valor guardado sai do saldo disponível e volta quando você resgata.',
    },
    {
      icon: 'pie_chart',
      title: 'Orçamentos por categoria',
      text: 'Defina um limite mensal para cada categoria e acompanhe quanto já foi gasto, com aviso quando estourar.',
    },
    {
      icon: 'insights',
      title: 'Análises e gráficos',
      text: 'Evolução mensal, gastos por meio de pagamento, compromissos dos próximos meses e progresso das metas.',
    },
  ];

  readonly steps = [
    { title: 'Crie sua conta', text: 'Cadastro rápido com nome, e-mail e senha.' },
    { title: 'Registre seus lançamentos', text: 'Entradas, saídas, parcelas e pagamentos que se repetem.' },
    { title: 'Acompanhe e planeje', text: 'Veja o saldo, os gráficos e defina metas e orçamentos.' },
  ];

  scrollTo(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
