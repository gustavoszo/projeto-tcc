import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ChatService } from '../../core/services/chat.service';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { ChatConversation, ChatMessage } from '../../core/models/chat.model';

const BOAS_VINDAS: ChatMessage = {
  role: 'assistant',
  text: 'Olá! Posso consultar seus lançamentos, explicar seus gastos e registrar receitas ou despesas para você. Como posso ajudar?',
};

@Component({
  selector: 'app-assistant',
  standalone: true,
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  templateUrl: './assistant.component.html',
  styleUrl: './assistant.component.scss',
})
export class AssistantComponent implements OnInit {
  private readonly chatService = inject(ChatService);
  private readonly store = inject(FinanceStoreService);

  @ViewChild('feed') private feedRef?: ElementRef<HTMLDivElement>;

  readonly messages = signal<ChatMessage[]>([BOAS_VINDAS]);
  readonly conversations = signal<ChatConversation[]>([]);
  readonly conversationId = signal<string | null>(null);
  readonly draft = signal('');
  readonly sending = signal(false);

  ngOnInit(): void {
    // Histórico: reabre a conversa mais recente do usuário.
    this.chatService.listConversations().subscribe({
      next: (conversations) => {
        this.conversations.set(conversations);
        if (conversations.length > 0) {
          this.openConversation(conversations[0].id);
        }
      },
    });
  }

  openConversation(id: string): void {
    if (!id) {
      this.newConversation();
      return;
    }
    this.chatService.listMessages(id).subscribe({
      next: (history) => {
        this.conversationId.set(id);
        this.messages.set([
          BOAS_VINDAS,
          ...history.map((m): ChatMessage => ({ role: m.role === 'USER' ? 'user' : 'assistant', text: m.content })),
        ]);
        this.scrollToBottom();
      },
    });
  }

  newConversation(): void {
    this.conversationId.set(null);
    this.messages.set([BOAS_VINDAS]);
  }

  deleteConversation(): void {
    const id = this.conversationId();
    if (!id) return;
    this.chatService.deleteConversation(id).subscribe({
      next: () => {
        this.conversations.update((list) => list.filter((c) => c.id !== id));
        this.newConversation();
      },
    });
  }

  send(): void {
    const text = this.draft().trim();
    if (!text || this.sending()) return;

    this.messages.update((messages) => [...messages, { role: 'user', text }]);
    this.draft.set('');
    this.sending.set(true);
    this.scrollToBottom();

    this.chatService.sendMessage({ message: text, conversationId: this.conversationId() }).subscribe({
      next: (response) => {
        const isNew = this.conversationId() === null;
        this.conversationId.set(response.conversationId);
        this.messages.update((messages) => [
          ...messages,
          { role: 'assistant', text: response.message ?? 'Não consegui gerar uma resposta agora.' },
        ]);
        // O assistente registrou algo: recarrega lançamentos, orçamentos e gráficos.
        if (response.actions?.length) {
          this.store.loadAll();
        }
        if (isNew) {
          this.chatService.listConversations().subscribe((c) => this.conversations.set(c));
        }
        this.sending.set(false);
        this.scrollToBottom();
      },
      error: () => {
        this.messages.update((messages) => [
          ...messages,
          { role: 'assistant', text: 'Não consegui falar com o assistente agora. Tente novamente em instantes.' },
        ]);
        this.sending.set(false);
        this.scrollToBottom();
      },
    });
  }

  private scrollToBottom(): void {
    queueMicrotask(() => {
      const el = this.feedRef?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
