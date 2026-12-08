/**
 * POST /api/whatsapp/send — Envio de template pela WhatsApp Cloud API (Meta)
 * ==========================================================================
 * ESQUELETO — sem credenciais reais, nada é enviado até o dia do chip.
 *
 * Body esperado (JSON):
 * {
 *   "to": "(31) 99344-5079",            // telefone do cliente
 *   "template": "confirmacao",          // confirmacao | lembrete_24h | lembrete_2h | cancelamento
 *   "params": { "nome": "...", "salao": "...", "servico": "...",
 *               "profissional": "...", "data": "...", "hora": "..." }
 * }
 *
 * Respostas:
 * - 503 { success: false, configured: false, ... } quando WHATSAPP_TOKEN ou
 *   WHATSAPP_PHONE_NUMBER_ID não estão configurados (estado atual).
 * - 200 { success: true, messageId } quando a Meta aceita o envio.
 * - 400 quando faltar telefone, template ou parâmetro do template.
 *
 * O token NUNCA aparece na resposta nem no log.
 */
import {
  WHATSAPP_TEMPLATES,
  getWhatsAppConfig,
  getWhatsAppServerStatus,
  isWhatsAppConfigured,
  sendWhatsAppTemplate,
  WhatsAppNotConfiguredError,
  type WhatsAppTemplateKey,
  type WhatsAppTemplateParams,
} from '../src/utils/whatsappCloudApi';

export default async function whatsappSendHandler(req: any, res: any) {
  if (req.method === 'GET') {
    // Só status (sem segredos) — útil para o painel mostrar se já dá para ligar.
    return res.status(200).json({ success: true, ...getWhatsAppServerStatus() });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido. Use POST.' });
  }

  const body = req.body || {};
  const to = String(body.to || '').trim();
  const template = String(body.template || '').trim() as WhatsAppTemplateKey;
  const params = (body.params || {}) as WhatsAppTemplateParams;

  if (!to) {
    return res.status(400).json({ success: false, error: 'Informe o telefone do destinatário ("to").' });
  }
  if (!WHATSAPP_TEMPLATES[template]) {
    return res.status(400).json({
      success: false,
      error: `Template desconhecido: "${template}". Use: ${Object.keys(WHATSAPP_TEMPLATES).join(', ')}.`,
    });
  }

  const config = getWhatsAppConfig();
  if (!isWhatsAppConfigured(config)) {
    return res.status(503).json({
      success: false,
      configured: false,
      error:
        'WhatsApp Cloud API não configurada. Defina WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID nas variáveis de ambiente do servidor (ver .env.example). Nenhuma mensagem foi enviada.',
    });
  }

  try {
    const result = await sendWhatsAppTemplate(to, template, params, config);
    return res.status(200).json({ success: true, template, to, messageId: result.messageId });
  } catch (err: any) {
    if (err instanceof WhatsAppNotConfiguredError) {
      return res.status(503).json({ success: false, configured: false, error: err.message });
    }
    return res.status(500).json({ success: false, error: err?.message || 'Erro ao enviar template.' });
  }
}
