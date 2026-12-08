/**
 * WhatsApp Cloud API (Meta) — Biovip — ESQUELETO
 * ============================================================
 * Preparação antecipada para o dia do chip (ver
 * `workspace/proactivity/whatsapp-api-biovip-preparacao.md`).
 *
 * O QUE ESTE ARQUIVO FAZ:
 * - Define os 4 templates aprovados no documento de preparação
 *   (confirmação, lembrete 24h, lembrete 2h, cancelamento).
 * - Monta o payload da Cloud API e envia via POST para
 *   graph.facebook.com (só funciona com as variáveis de ambiente
 *   configuradas — sem elas, nada é enviado).
 * - Classifica respostas recebidas no webhook (SIM / REMARCAR).
 *
 * O QUE ESTE ARQUIVO NÃO FAZ (de propósito):
 * - NÃO guarda token, número ou credencial real no código.
 *   Tudo vem de variáveis de ambiente do servidor
 *   (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
 *   WHATSAPP_BUSINESS_ACCOUNT_ID, WHATSAPP_VERIFY_TOKEN).
 * - NÃO dispara nenhum fluxo automático: os pontos de chamada no
 *   agendamento estão marcados com TODO e ficam desligados até o
 *   número real existir.
 * - NÃO responde o cliente no webhook: só classifica a intenção.
 *   A lógica de remarcação/cancelamento ainda não existe.
 */

export type WhatsAppTemplateKey =
  | 'confirmacao'
  | 'lembrete_24h'
  | 'lembrete_2h'
  | 'cancelamento';

export interface WhatsAppTemplateParams {
  nome?: string;
  salao?: string;
  servico?: string;
  profissional?: string;
  data?: string;
  hora?: string;
}

export interface WhatsAppTemplateDef {
  key: WhatsAppTemplateKey;
  /**
   * Nome do template como aprovado na Meta Business Suite.
   * Os nomes abaixo são PLACEHOLDERS — trocar pelos nomes reais
   * depois que a Meta aprovar os 4 templates (a aprovação pode
   * levar de minutos a 1 dia).
   */
  metaName: string;
  language: string;
  /** Parâmetros na ordem em que aparecem no texto do template. */
  params: Array<keyof WhatsAppTemplateParams>;
  /** Texto de referência do documento de preparação (não é enviado — só documenta). */
  body: string;
}

export const WHATSAPP_TEMPLATES: Record<WhatsAppTemplateKey, WhatsAppTemplateDef> = {
  confirmacao: {
    key: 'confirmacao',
    metaName: 'biovip_confirmacao',
    language: 'pt_BR',
    params: ['nome', 'salao', 'servico', 'profissional', 'data', 'hora'],
    body: 'Olá, {{nome}}! Seu horário na {{salao}} está confirmado: {{servico}} com {{profissional}}, dia {{data}} às {{hora}}. Qualquer mudança, responda aqui. Até lá!',
  },
  lembrete_24h: {
    key: 'lembrete_24h',
    metaName: 'biovip_lembrete_24h',
    language: 'pt_BR',
    params: ['nome', 'salao', 'servico', 'hora', 'profissional'],
    body: 'Oi, {{nome}}! Passando para lembrar do seu horário amanhã na {{salao}}: {{servico}} às {{hora}} com {{profissional}}. Confirma que vai? Responda SIM para confirmar ou REMARCAR para mudar.',
  },
  lembrete_2h: {
    key: 'lembrete_2h',
    metaName: 'biovip_lembrete_2h',
    language: 'pt_BR',
    params: ['nome', 'salao', 'hora'],
    body: '{{nome}}, seu horário na {{salao}} é daqui a 2 horas, às {{hora}}. Te esperamos!',
  },
  cancelamento: {
    key: 'cancelamento',
    metaName: 'biovip_cancelamento',
    language: 'pt_BR',
    params: ['nome', 'data', 'hora', 'salao'],
    body: '{{nome}}, seu horário de {{data}} às {{hora}} na {{salao}} foi cancelado. Quer remarcar? Responda REMARCAR que te mando os horários livres.',
  },
};

export interface WhatsAppConfig {
  token: string;
  phoneNumberId: string;
  businessAccountId: string;
  verifyToken: string;
  apiVersion: string;
}

/** Lê a configuração das variáveis de ambiente (servidor apenas — nunca exponha no cliente). */
export function getWhatsAppConfig(): WhatsAppConfig {
  const env =
    typeof process !== 'undefined' && (process as any).env ? (process as any).env : {};
  return {
    token: String(env.WHATSAPP_TOKEN || '').trim(),
    phoneNumberId: String(env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    businessAccountId: String(env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim(),
    verifyToken: String(env.WHATSAPP_VERIFY_TOKEN || '').trim(),
    apiVersion: String(env.WHATSAPP_API_VERSION || 'v21.0').trim() || 'v21.0',
  };
}

export function isWhatsAppConfigured(config: WhatsAppConfig = getWhatsAppConfig()): boolean {
  return Boolean(config.token && config.phoneNumberId);
}

/**
 * Status da configuração para o painel (NUNCA devolve valores de segredo,
 * só flags de presença).
 */
export function getWhatsAppServerStatus(config: WhatsAppConfig = getWhatsAppConfig()) {
  return {
    configured: isWhatsAppConfigured(config),
    hasToken: Boolean(config.token),
    hasPhoneNumberId: Boolean(config.phoneNumberId),
    hasBusinessAccountId: Boolean(config.businessAccountId),
    hasVerifyToken: Boolean(config.verifyToken),
    apiVersion: config.apiVersion,
    templates: Object.values(WHATSAPP_TEMPLATES).map((t) => ({
      key: t.key,
      metaName: t.metaName,
      language: t.language,
    })),
  };
}

/**
 * Normaliza o telefone do destinatário para o formato da Cloud API:
 * só dígitos, com DDI 55 quando vier número brasileiro de 10/11 dígitos.
 * Ex.: (31) 99344-5079 -> 5531993445079.
 */
export function normalizeWhatsAppPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export class WhatsAppNotConfiguredError extends Error {
  constructor() {
    super(
      'WhatsApp Cloud API não configurada: defina WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID nas variáveis de ambiente do servidor.'
    );
    this.name = 'WhatsAppNotConfiguredError';
  }
}

export interface WhatsAppTemplatePayload {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  type: 'template';
  template: {
    name: string;
    language: { code: string };
    components: Array<{
      type: 'body';
      parameters: Array<{ type: 'text'; text: string }>;
    }>;
  };
}

/** Monta o corpo do POST da Cloud API. Lança erro se faltar parâmetro do template. */
export function buildTemplatePayload(
  to: string,
  templateKey: WhatsAppTemplateKey,
  params: WhatsAppTemplateParams
): WhatsAppTemplatePayload {
  const def = WHATSAPP_TEMPLATES[templateKey];
  if (!def) throw new Error(`Template de WhatsApp desconhecido: ${String(templateKey)}`);
  const normalizedTo = normalizeWhatsAppPhone(to);
  if (!normalizedTo) throw new Error('Telefone do destinatário inválido.');
  const missing = def.params.filter((p) => !String(params[p] ?? '').trim());
  if (missing.length > 0) {
    throw new Error(
      `Template "${templateKey}" precisa dos parâmetros: ${missing.join(', ')}.`
    );
  }
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: normalizedTo,
    type: 'template',
    template: {
      name: def.metaName,
      language: { code: def.language },
      components: [
        {
          type: 'body',
          parameters: def.params.map((p) => ({
            type: 'text' as const,
            text: String(params[p]),
          })),
        },
      ],
    },
  };
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  raw?: unknown;
}

/**
 * Envia um template pela Cloud API oficial da Meta.
 * Sem WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID configurados, lança
 * WhatsAppNotConfiguredError e NADA é enviado.
 */
export async function sendWhatsAppTemplate(
  to: string,
  templateKey: WhatsAppTemplateKey,
  params: WhatsAppTemplateParams,
  config: WhatsAppConfig = getWhatsAppConfig()
): Promise<WhatsAppSendResult> {
  if (!isWhatsAppConfigured(config)) throw new WhatsAppNotConfiguredError();
  const payload = buildTemplatePayload(to, templateKey, params);
  const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Falha ao enviar template "${templateKey}": ${detail}`);
  }
  const messageId =
    (Array.isArray(data?.messages) && data.messages[0]?.id) || data?.messages?.[0]?.id;
  return { success: true, messageId, raw: data };
}

// ---------------------------------------------------------------------------
// Webhook (recebimento)
// ---------------------------------------------------------------------------

/** Valida o token de verificação do webhook (hub.verify_token) contra o .env. */
export function verifyWebhookToken(
  mode: string | undefined,
  token: string | undefined,
  config: WhatsAppConfig = getWhatsAppConfig()
): boolean {
  if (mode !== 'subscribe') return false;
  if (!config.verifyToken) return false;
  return token === config.verifyToken;
}

export type IncomingIntent = 'confirm' | 'reschedule' | 'other';

export interface IncomingWhatsAppMessage {
  from: string;
  messageId: string;
  text: string;
  timestamp: string;
  intent: IncomingIntent;
}

/**
 * Classifica a resposta do cliente:
 * - "SIM" -> confirm (confirmar o horário)
 * - "REMARCAR" -> reschedule (pedir remarcação)
 * - qualquer outra coisa -> other
 * A lógica de remarcação/cancelamento AINDA NÃO EXISTE — o webhook só
 * classifica e registra por enquanto.
 */
export function classifyIncomingText(text: string): IncomingIntent {
  const clean = String(text || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (clean === 'SIM' || clean.startsWith('SIM ') || clean === 'CONFIRMO' || clean === 'CONFIRMAR') {
    return 'confirm';
  }
  if (clean.includes('REMARCAR')) return 'reschedule';
  return 'other';
}

/** Extrai as mensagens de texto do payload do webhook da Meta. */
export function parseIncomingWebhook(body: any): IncomingWhatsAppMessage[] {
  const out: IncomingWhatsAppMessage[] = [];
  const entries = Array.isArray(body?.entry) ? body.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const value = change?.value || {};
      const messages = Array.isArray(value?.messages) ? value.messages : [];
      for (const msg of messages) {
        if (msg?.type !== 'text' || !msg?.text?.body) continue;
        const text = String(msg.text.body);
        out.push({
          from: String(msg.from || ''),
          messageId: String(msg.id || ''),
          text,
          timestamp: String(msg.timestamp || ''),
          intent: classifyIncomingText(text),
        });
      }
    }
  }
  return out;
}
