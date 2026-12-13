import { Component, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { ChatService } from '../../../core/services/chat.service';
import { FinanceStoreService } from '../../../core/services/finance-store.service';
import { ChatMessage } from '../../../core/models/chat.model';

/** Nome exibido do assistente. Trocar aqui muda o botão e o painel. */
export const ASSISTANT_NAME = 'Prumo';

const BOAS_VINDAS: ChatMessage = {
  role: 'assistant',
  text: 'Oi! Pode perguntar algo rápido sobre suas finanças, como "quanto gastei com mercado este mês?".',
};

const SUGESTOES = ['Quanto gastei este mês?', 'Qual orçamento está mais apertado?', 'Registrar uma despesa'];

/**
 * Botão flutuante presente em todas as telas logadas. Abre um painel com
 * uma conversa rápida; a conversa completa (com histórico) fica na aba Assistant.
 * Fica oculto na própria aba Assistant para não duplicar o chat.
 */
@Component({
  selector: 'app-chat-bubble',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  templateUrl: './chat-bubble.component.html',
  styleUrl: './chat-bubble.component.scss',
})
export class ChatBubbleComponent {
  private readonly chatService = inject(ChatService);
  private readonly store = inject(FinanceStoreService);
  private readonly router = inject(Router);

  @ViewChild('feed') private feedRef?: ElementRef<HTMLDivElement>;
  @ViewChild('input') private inputRef?: ElementRef<HTMLTextAreaElement>;

  readonly name = ASSISTANT_NAME;
  readonly suggestions = SUGESTOES;

  readonly open = signal(false);
  readonly messages = signal<ChatMessage[]>([BOAS_VINDAS]);
  readonly conversationId = signal<string | null>(null);
  readonly draft = signal('');
  readonly sending = signal(false);
  readonly unread = signal(false);

  private readonly url = signal(this.router.url);
  readonly hidden = computed(() => this.url().startsWith('/assistant'));
  readonly onlyWelcome = computed(() => this.messages().length === 1);

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.url.set(e.urlAfterRedirects);
        if (this.hidden()) this.open.set(false);
      });
  }

  toggle(): void {
    this.open.update((v) => !v);
    if (this.open()) {
      this.unread.set(false);
      this.scrollToBottom();
      setTimeout(() => this.inputRef?.nativeElement.focus(), 50);
    }
  }

  close(): void {
    this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) this.close();
  }

  newConversation(): void {
    this.conversationId.set(null);
    this.messages.set([BOAS_VINDAS]);
  }

  openFull(): void {
    this.close();
    this.router.navigate(['/assistant']);
  }

  ask(text: string): void {
    this.draft.set(text);
    this.send();
  }

  onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.send();
    }
  }

  send(): void {
    const text = this.draft().trim();
    if (!text || this.sending()) return;

    this.messages.update((m) => [...m, { role: 'user', text }]);
    this.draft.set('');
    this.sending.set(true);
    this.scrollToBottom();

    this.chatService.sendMessage({ message: text, conversationId: this.conversationId() }).subscribe({
      next: (response) => {
        this.conversationId.set(response.conversationId);
        this.messages.update((m) => [
          ...m,
          { role: 'assistant', text: response.message ?? 'Não consegui gerar uma resposta agora.' },
        ]);
        // O assistente registrou algo: atualiza lançamentos, orçamentos e gráficos da tela atual.
        if (response.actions?.length) this.store.loadAll();
        if (!this.open()) this.unread.set(true);
        this.sending.set(false);
        this.scrollToBottom();
      },
      error: () => {
        this.messages.update((m) => [
          ...m,
          { role: 'assistant', text: 'Não consegui falar com o assistente agora. Tente de novo em instantes.' },
        ]);
        this.sending.set(false);
        this.scrollToBottom();
      },
    });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.feedRef?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
