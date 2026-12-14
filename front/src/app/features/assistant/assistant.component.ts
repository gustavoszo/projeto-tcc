import { Component, ElementRef, OnInit, ViewChild, computed, effect, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { ActionCard, ChatConversation } from '../../core/models/chat.model';
import { Transaction } from '../../core/models/transaction.model';
import { ChatSessionService } from '../../core/services/chat-session.service';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { PrumoMarkComponent } from '../../shared/components/prumo-mark/prumo-mark.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { richText } from '../../shared/utils/rich-text';
import { brl2, fmtDate } from '../analytics/insights.text';
import { soft } from '../goals/goals.logic';
import { TransactionDialogComponent } from '../ledger/components/transaction-dialog/transaction-dialog.component';
import { categoryColor, categoryIcon } from '../ledger/ledger.logic';

interface Suggestion {
  icon: string;
  text: string;
}

const SUGESTOES: Suggestion[] = [
  { icon: 'payments', text: 'Quanto gastei este mês?' },
  { icon: 'speed', text: 'Qual orçamento está mais apertado?' },
  { icon: 'account_balance_wallet', text: 'Como está meu saldo?' },
  { icon: 'receipt_long', text: 'Quais foram meus últimos lançamentos?' },
  { icon: 'add_circle', text: 'Registrar uma despesa' },
  { icon: 'savings', text: 'Onde posso economizar?' },
];

interface ConversationGroup {
  label: string;
  items: ChatConversation[];
}

@Component({
  selector: 'app-assistant',
  standalone: true,
  imports: [MatIconModule, MatMenuModule, PrumoMarkComponent],
  templateUrl: './assistant.component.html',
  styleUrl: './assistant.component.scss',
})
export class AssistantComponent implements OnInit {
  private readonly dialog = inject(MatDialog);
  readonly session = inject(ChatSessionService);
  readonly store = inject(FinanceStoreService);

  @ViewChild('feed') private feedRef?: ElementRef<HTMLDivElement>;
  @ViewChild('input') private inputRef?: ElementRef<HTMLTextAreaElement>;

  readonly suggestions = SUGESTOES;
  readonly brl2 = brl2;
  readonly fmtDate = fmtDate;
  readonly soft = soft;
  readonly richText = richText;

  readonly draft = signal('');
  readonly drawerOpen = signal(false);

  /** Conversas agrupadas por quão recentes são. */
  readonly groups = computed<ConversationGroup[]>(() => {
    const startToday = new Date();
    startToday.setHours(0, 0, 0, 0);
    const weekAgo = startToday.getTime() - 6 * 86_400_000;
    const today: ChatConversation[] = [];
    const week: ChatConversation[] = [];
    const older: ChatConversation[] = [];
    for (const c of this.session.conversations()) {
      const t = new Date(c.updatedAt).getTime();
      (t >= startToday.getTime() ? today : t >= weekAgo ? week : older).push(c);
    }
    return [
      { label: 'Hoje', items: today },
      { label: 'Esta semana', items: week },
      { label: 'Antes', items: older },
    ].filter((g) => g.items.length > 0);
  });

  constructor() {
    // Mantém a conversa rolada até o fim quando chega mensagem nova.
    effect(() => {
      this.session.messages();
      this.session.thinking();
      this.scrollToBottom();
    });
  }

  ngOnInit(): void {
    this.store.loadAll();
    this.session.init();
  }

  // ---------- Conversas ----------
  newConversation(): void {
    this.session.newConversation();
    this.drawerOpen.set(false);
    setTimeout(() => this.inputRef?.nativeElement.focus());
  }

  openConversation(id: string): void {
    this.session.open(id);
    this.drawerOpen.set(false);
  }

  removeConversation(c: ChatConversation): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir conversa',
          message: `Tem certeza que deseja excluir "${c.title}"? Isso não pode ser desfeito.`,
          confirmLabel: 'Excluir',
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) this.session.remove(c.id);
      });
  }

  convDate(c: ChatConversation): string {
    const d = new Date(c.updatedAt);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  // ---------- Escrever ----------
  /** Sem isto o navegador enviaria o formulário e recarregaria a página. */
  onSubmit(e: Event): void {
    e.preventDefault();
    this.send();
  }

  send(): void {
    const text = this.draft().trim();
    if (!text || this.session.sending()) return;
    this.session.send(text);
    this.draft.set('');
    this.resize();
  }

  ask(text: string): void {
    this.session.send(text);
  }

  onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.send();
    }
  }

  onInput(value: string): void {
    this.draft.set(value);
    this.resize();
  }

  /** A caixa cresce com o texto, até 5 linhas. */
  private resize(): void {
    setTimeout(() => {
      const el = this.inputRef?.nativeElement;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.feedRef?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  // ---------- Cartão de ação ----------
  /** Versão atual do lançamento (editado depois, por exemplo) ou a cópia de quando foi criado. */
  tx(card: ActionCard): Transaction | undefined {
    return this.store.transactions().find((t) => t.id === card.transactionId) ?? card.snapshot;
  }

  icon(t: Transaction): string {
    return categoryIcon(this.store.categoryById().get(t.categoryId));
  }

  color(t: Transaction): string {
    return t.type === 'INCOME' ? '#248a3d' : categoryColor(this.store.categoryById().get(t.categoryId));
  }

  categoryName(t: Transaction): string {
    return this.store.categoryById().get(t.categoryId)?.name ?? 'Sem categoria';
  }

  canEdit(card: ActionCard): boolean {
    const t = this.store.transactions().find((x) => x.id === card.transactionId);
    return !!t && !card.undone && t.date <= this.store.today;
  }

  editCard(card: ActionCard): void {
    const t = this.store.transactions().find((x) => x.id === card.transactionId);
    if (!t || !this.canEdit(card)) return;
    this.dialog.open(TransactionDialogComponent, { data: { transaction: t }, width: '500px', maxWidth: '95vw' });
  }

  undoCard(card: ActionCard): void {
    this.session.undo(card);
  }
}
