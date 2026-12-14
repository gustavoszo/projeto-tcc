import { Transaction } from './transaction.model';

export interface ChatRequest {
  message: string;
  /** Sem conversationId, a API abre uma nova conversa. */
  conversationId?: string | null;
}

export interface ChatResponse {
  conversationId: string;
  message: string;
  /** true quando a resposta é a mensagem de contingência (modelo indisponível). */
  fallback: boolean;
  /** Ações executadas pelo assistente, ex.: "TRANSACAO_CRIADA:42". */
  actions: string[];
}

export interface ChatConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatHistoryMessage {
  id: number;
  role: 'USER' | 'ASSISTANT';
  content: string;
  createdAt: string;
}

/** Cartão mostrado abaixo da resposta quando o assistente registra algo. */
export interface ActionCard {
  kind: 'transaction';
  transactionId: number;
  /** Cópia do lançamento no momento em que foi criado (continua visível após desfazer). */
  snapshot?: Transaction;
  undone?: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  cards?: ActionCard[];
  /** Falha ao falar com o assistente; `retryText` é a pergunta a reenviar. */
  failed?: boolean;
  retryText?: string;
}
