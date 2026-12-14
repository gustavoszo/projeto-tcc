import { Component, ElementRef, HostListener, ViewChild, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { ChatSessionService } from '../../../core/services/chat-session.service';
import { ChatMessage } from '../../../core/models/chat.model';
import { richText } from '../../utils/rich-text';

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
  private readonly session = inject(ChatSessionService);
  private readonly router = inject(Router);

  @ViewChild('feed') private feedRef?: ElementRef<HTMLDivElement>;
  @ViewChild('input') private inputRef?: ElementRef<HTMLTextAreaElement>;

  readonly name = ASSISTANT_NAME;
  readonly suggestions = SUGESTOES;
  readonly rich = richText;

  readonly open = signal(false);
  readonly draft = signal('');
  readonly unread = signal(false);

  // A conversa é a mesma da aba Assistente (estado no ChatSessionService).
  readonly messages = computed<ChatMessage[]>(() => [BOAS_VINDAS, ...this.session.messages()]);
  readonly sending = this.session.sending;
  readonly thinking = this.session.thinking;
  readonly onlyWelcome = this.session.isEmpty;

  private readonly url = signal(this.router.url);
  readonly hidden = computed(() => this.url().startsWith('/assistant'));

  private lastCount = this.session.messages().length;

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.url.set(e.urlAfterRedirects);
        if (this.hidden()) this.open.set(false);
      });

    effect(() => {
      const messages = this.session.messages();
      const last = messages[messages.length - 1];
      if (messages.length > this.lastCount && last?.role === 'assistant' && !this.open() && !this.hidden()) {
        this.unread.set(true);
      }
      this.lastCount = messages.length;
      this.scrollToBottom();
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
    this.session.newConversation();
  }

  openFull(): void {
    this.close();
    this.router.navigate(['/assistant']);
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

  send(): void {
    const text = this.draft().trim();
    if (!text || this.sending()) return;
    this.session.send(text);
    this.draft.set('');
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.feedRef?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
