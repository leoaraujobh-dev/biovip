/**
 * /api/whatsapp/webhook — Webhook da WhatsApp Cloud API (Meta)
 * ============================================================
 * ESQUELETO — só estrutura e validação. Nenhuma resposta automática é
 * enviada e nenhuma remarcação acontece aqui (ainda).
 *
 * GET  ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
 *   Verificação da Meta: devolve o challenge quando o token confere com
 *   WHATSAPP_VERIFY_TOKEN do .env. Sem o token configurado, recusa (403).
 *
 * POST (evento da Meta)
 *   Recebe mensagens de texto do cliente, classifica a intenção e registra:
 *   - "SIM"        -> intent "confirm"     (confirmar o horário)
 *   - "REMARCAR"   -> intent "reschedule"  (pedir remarcação)
 *   - outra coisa  -> intent "other"
 *
 * TODO (dia do chip, com o número real):
 * - intent "confirm": marcar o agendamento como confirmado no Firestore.
 * - intent "reschedule": responder com os horários livres e remarcar.
 * - intent "other": encaminhar para atendimento humano / registrar lead.
 * Hoje o webhook SÓ registra — não altera nenhum agendamento.
 */
import {
  getWhatsAppConfig,
  parseIncomingWebhook,
  verifyWebhookToken,
  type IncomingWhatsAppMessage,
} from '../src/utils/whatsappCloudApi';

export interface WhatsAppWebhookLog {
  id: string;
  from: string;
  text: string;
  intent: IncomingWhatsAppMessage['intent'];
  receivedAt: string;
}

const recentWebhookLogs: WhatsAppWebhookLog[] = [];

export function getRecentWhatsAppWebhooks(): WhatsAppWebhookLog[] {
  return recentWebhookLogs;
}

function recordIncoming(msg: IncomingWhatsAppMessage): WhatsAppWebhookLog {
  const entry: WhatsAppWebhookLog = {
    id: msg.messageId || `wamid_${Date.now()}`,
    from: msg.from,
    text: msg.text,
    intent: msg.intent,
    receivedAt: new Date().toISOString(),
  };
  recentWebhookLogs.unshift(entry);
  if (recentWebhookLogs.length > 25) recentWebhookLogs.length = 25;
  return entry;
}

export default async function whatsappWebhookHandler(req: any, res: any) {
  // ---- Verificação da Meta (GET) ----
  if (req.method === 'GET') {
    const mode = String(req.query?.['hub.mode'] || '');
    const token = String(req.query?.['hub.verify_token'] || '');
    const challenge = String(req.query?.['hub.challenge'] || '');
    const config = getWhatsAppConfig();
    if (verifyWebhookToken(mode, token, config)) {
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ success: false, error: 'Token de verificação do webhook inválido.' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido.' });
  }

  // ---- Recebimento de mensagens (POST) ----
  try {
    const body = req.body || {};
    const incoming = parseIncomingWebhook(body);
    const logged = incoming.map((msg) => {
      const entry = recordIncoming(msg);
      console.log('💬 [WhatsApp Webhook]:', entry.from, '| intent:', entry.intent, '|', entry.text);
      // TODO (dia do chip): agir conforme a intenção — hoje só registra.
      // - "confirm":    marcar agendamento como confirmado no Firestore.
      // - "reschedule": responder com horários livres (template) e remarcar.
      // - "other":      encaminhar para atendimento humano.
      return entry;
    });
    // A Meta exige 200 rápido; o processamento real fica para depois.
    return res.status(200).json({ received: true, messages: logged.length, log: logged });
  } catch (err: any) {
    return res.status(500).json({ received: false, error: err?.message || 'Erro no webhook do WhatsApp.' });
  }
}
