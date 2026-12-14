import { Injectable, computed, inject, signal } from '@angular/core';
import { ActionCard, ChatConversation, ChatMessage } from '../models/chat.model';
import { ChatService } from './chat.service';
import { FinanceStoreService } from './finance-store.service';
import { TransactionService } from './transaction.service';

/**
 * Estado único da conversa com o Prumo. O balão flutuante e a aba Assistente
 * usam este mesmo serviço, então o que se fala em um aparece no outro.
 */
const NEW = '__nova__';

@Injectable({ providedIn: 'root' })
export class ChatSessionService {
  private readonly chat = inject(ChatService);
  private readonly store = inject(FinanceStoreService);
  private readonly transactions = inject(TransactionService);

  readonly messages = signal<ChatMessage[]>([]);
  readonly conversations = signal<ChatConversation[]>([]);
  readonly conversationId = signal<string | null>(null);
  /** Conversa que está aguardando resposta (NEW = conversa ainda sem id); null = ninguém. */
  private readonly pending = signal<string | null>(null);
  /** Há uma resposta a caminho em alguma conversa (bloqueia novo envio). */
  readonly sending = computed(() => this.pending() !== null);
  /** A resposta a caminho é da conversa que está na tela (mostra "Prumo está pensando"). */
  readonly thinking = computed(() => this.pending() !== null && this.pending() === (this.conversationId() ?? NEW));
  readonly isEmpty = computed(() => this.messages().length === 0);

  private initialized = false;

  /** Carrega a lista de conversas; na primeira vez, reabre a mais recente. */
  init(openLatest = true): void {
    if (this.initialized) return;
    this.initialized = true;
    this.chat.listConversations().subscribe({
      next: (list) => {
        this.conversations.set(list);
        if (openLatest && list.length > 0 && this.conversationId() === null && this.messages().length === 0) {
          this.open(list[0].id);
        }
      },
      error: () => (this.initialized = false),
    });
  }

  refreshConversations(): void {
    this.chat.listConversations().subscribe((list) => this.conversations.set(list));
  }

  open(id: string): void {
    this.chat.listMessages(id).subscribe((history) => {
      this.conversationId.set(id);
      this.messages.set(
        history.map((m): ChatMessage => ({ role: m.role === 'USER' ? 'user' : 'assistant', text: m.content }))
      );
    });
  }

  newConversation(): void {
    this.conversationId.set(null);
    this.messages.set([]);
  }

  remove(id: string): void {
    this.chat.deleteConversation(id).subscribe(() => {
      this.conversations.update((list) => list.filter((c) => c.id !== id));
      if (this.conversationId() === id) this.newConversation();
    });
  }

  send(text: string): void {
    const message = text.trim();
    if (!message || this.sending()) return;

    const origin = this.conversationId();
    const key = origin ?? NEW;
    // Uma tentativa que falhou some da tela quando se reenvia a mesma pergunta.
    this.messages.update((m) => [...m.filter((x) => !x.failed), { role: 'user', text: message }]);
    this.pending.set(key);

    // Se a pessoa trocou de conversa enquanto esperava, a resposta fica salva no servidor
    // e aparece ao reabrir aquela conversa; não entra na conversa que está na tela.
    const stillHere = () => (this.conversationId() ?? NEW) === key;

    this.chat.sendMessage({ message, conversationId: origin }).subscribe({
      next: (response) => {
        const here = stillHere();
        if (here) {
          this.conversationId.set(response.conversationId);
          this.messages.update((m) => [
            ...m,
            { role: 'assistant', text: response.message ?? 'Não consegui gerar uma resposta agora.' },
          ]);
        }
        this.pending.set(null);
        if (origin === null) this.refreshConversations();
        if (response.actions?.length) this.afterActions(response.actions, here);
      },
      error: () => {
        if (stillHere()) {
          this.messages.update((m) => [
            ...m,
            { role: 'assistant', text: 'Não consegui falar com o Prumo agora.', failed: true, retryText: message },
          ]);
        }
        this.pending.set(null);
      },
    });
  }

  retry(text: string): void {
    this.send(text);
  }

  /** O assistente mexeu nos dados: atualiza as telas e monta os cartões de ação. */
  private afterActions(actions: string[], attach: boolean): void {
    const ids = actions
      .filter((a) => a.startsWith('TRANSACAO_CRIADA:'))
      .map((a) => Number(a.split(':')[1]))
      .filter((n) => !Number.isNaN(n));

    this.transactions.findAll().subscribe((list) => {
      this.store.transactions.set(list);
      this.store.refreshBudgets();
      this.store.refreshRecurring();
      if (ids.length === 0 || !attach) return;
      const cards: ActionCard[] = ids.map((id) => ({
        kind: 'transaction',
        transactionId: id,
        snapshot: list.find((t) => t.id === id),
      }));
      // Anexa os cartões à última resposta do assistente.
      this.messages.update((messages) => {
        const copy = [...messages];
        for (let i = copy.length - 1; i >= 0; i--) {
          if (copy[i].role === 'assistant') {
            copy[i] = { ...copy[i], cards: [...(copy[i].cards ?? []), ...cards] };
            break;
          }
        }
        return copy;
      });
    });
  }

  /** Desfaz um lançamento criado pelo assistente. */
  undo(card: ActionCard): void {
    this.transactions.delete(card.transactionId, false).subscribe(() => {
      this.store.refreshTransactions();
      this.store.refreshBudgets();
      this.messages.update((messages) =>
        messages.map((m) => ({
          ...m,
          cards: m.cards?.map((c) => (c === card ? { ...c, undone: true } : c)),
        }))
      );
    });
  }
}
