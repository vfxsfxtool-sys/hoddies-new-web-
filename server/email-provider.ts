import { sanitizeSafeUrl } from '../src/lib/marketing';
import { EmailCampaign, EmailProviderStatus, HoodieProduct } from '../src/lib/types';

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getEmailProviderStatus(): EmailProviderStatus {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const sendgridKey = (process.env.SENDGRID_API_KEY || '').trim();
  const fromEmail = (
    process.env.EMAIL_FROM ||
    process.env.RESEND_FROM ||
    process.env.MAIL_FROM ||
    ''
  ).trim();

  if (resendKey && fromEmail) {
    return {
      configured: true,
      provider: 'resend',
      fromEmail,
      missingEnvVars: [],
      setupHint: 'Resend API is configured and ready for outbound campaign delivery.',
    };
  }
  if (sendgridKey && fromEmail) {
    return {
      configured: true,
      provider: 'sendgrid',
      fromEmail,
      missingEnvVars: [],
      setupHint: 'SendGrid API is configured and ready for outbound campaign delivery.',
    };
  }

  const missing: string[] = [];
  if (!resendKey && !sendgridKey) {
    missing.push('RESEND_API_KEY (or SENDGRID_API_KEY)');
  }
  if (!fromEmail) {
    missing.push('EMAIL_FROM');
  }

  return {
    configured: false,
    provider: 'none',
    fromEmail: '',
    missingEnvVars: missing,
    setupHint: `Email delivery provider is not configured. Missing server env vars: ${missing.join(', ')}. Campaigns can be drafted and scheduled, but will not send until a verified sender domain and provider key are added.`,
  };
}

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

export interface SendEmailResult {
  ok: boolean;
  provider: 'resend' | 'sendgrid' | 'none';
  messageId?: string;
  error?: string;
}

export async function sendTransactionalEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const status = getEmailProviderStatus();
  if (!status.configured || !status.fromEmail) {
    return {
      ok: false,
      provider: 'none',
      error: status.setupHint,
    };
  }

  try {
    if (status.provider === 'resend') {
      const apiKey = (process.env.RESEND_API_KEY || '').trim();
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: status.fromEmail,
          to: [input.to],
          subject: input.subject,
          text: input.text,
          html: input.html,
          ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          provider: 'resend',
          error: json.message || json.error || `Resend returned HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        provider: 'resend',
        ...(json.id ? { messageId: String(json.id) } : {}),
      };
    }

    if (status.provider === 'sendgrid') {
      const apiKey = (process.env.SENDGRID_API_KEY || '').trim();
      const match = status.fromEmail.match(/^(.+?)\s*<([^>]+)>$/);
      const fromObj = match
        ? { name: match[1].replace(/^"|"$/g, '').trim(), email: match[2].trim() }
        : { email: status.fromEmail };

      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: input.to }] }],
          from: fromObj,
          subject: input.subject,
          content: [
            { type: 'text/plain', value: input.text },
            { type: 'text/html', value: input.html },
          ],
          ...(input.replyTo ? { reply_to: { email: input.replyTo } } : {}),
        }),
      });
      if (!res.ok) {
        const textBody = await res.text().catch(() => '');
        return {
          ok: false,
          provider: 'sendgrid',
          error: textBody.slice(0, 240) || `SendGrid returned HTTP ${res.status}`,
        };
      }
      const msgId = res.headers.get('x-message-id') || undefined;
      return {
        ok: true,
        provider: 'sendgrid',
        ...(msgId ? { messageId: msgId } : {}),
      };
    }

    return { ok: false, provider: 'none', error: 'No email provider configured.' };
  } catch (err) {
    return {
      ok: false,
      provider: status.provider,
      error: err instanceof Error ? err.message : 'Network error sending email.',
    };
  }
}

export function renderCampaignEmail(params: {
  campaign: Pick<EmailCampaign, 'subject' | 'preheader' | 'bodyText' | 'ctaLabel' | 'ctaUrl'>;
  brandName: string;
  unsubscribeUrl: string;
  featuredProduct?: HoodieProduct;
}): { html: string; text: string } {
  const brand = escapeHtml(params.brandName || 'ZORVIQUE');
  const subjectEsc = escapeHtml(params.campaign.subject);
  const previewEsc = escapeHtml(params.campaign.preheader || '');
  const paragraphs = String(params.campaign.bodyText || '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2A2A27;">${escapeHtml(block).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');

  const safeCtaUrl = sanitizeSafeUrl(params.campaign.ctaUrl);
  const ctaHtml =
    safeCtaUrl && params.campaign.ctaLabel?.trim()
      ? `<div style="margin:24px 0 8px;">
          <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;background:#111111;color:#F7F7F5;text-decoration:none;padding:12px 26px;border-radius:999px;font-size:13px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(params.campaign.ctaLabel.trim())}</a>
        </div>`
      : '';

  const product = params.featuredProduct;
  const prodImg = product
    ? sanitizeSafeUrl(product.primaryImageUrl || product.variants?.[0]?.imageUrl)
    : '';
  const prodHtml = product
    ? `<div style="margin:20px 0;padding:14px;background:#F7F7F5;border:1px solid #E5E5DF;border-radius:14px;display:flex;align-items:center;gap:14px;">
        ${
          prodImg && /^https?:\/\//i.test(prodImg)
            ? `<img src="${escapeHtml(prodImg)}" alt="${escapeHtml(product.name)}" width="72" height="84" style="width:72px;height:84px;object-fit:cover;border-radius:10px;display:block;" />`
            : ''
        }
        <div>
          <p style="margin:0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#6E6E68;">New Release</p>
          <p style="margin:4px 0 2px;font-size:16px;font-weight:700;color:#111111;">${escapeHtml(product.name)}</p>
          <p style="margin:0;font-size:13px;color:#3E3E3A;">PKR ${Math.round(product.pricePkr).toLocaleString('en-US')}</p>
        </div>
      </div>`
    : '';

  const unsubSafe = escapeHtml(params.unsubscribeUrl);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${subjectEsc}</title>
  </head>
  <body style="margin:0;padding:24px;background:#EFEFEA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    ${previewEsc ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${previewEsc}</div>` : ''}
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E5E5DF;">
      <div style="background:#111111;color:#F7F7F5;padding:18px 28px;font-size:16px;font-weight:800;letter-spacing:0.16em;">
        ${brand}
      </div>
      <div style="padding:28px;">
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;color:#111111;">${subjectEsc}</h1>
        ${paragraphs}
        ${prodHtml}
        ${ctaHtml}
      </div>
      <div style="padding:18px 28px;background:#F7F7F5;border-top:1px solid #E5E5DF;font-size:12px;color:#6E6E68;line-height:1.5;">
        <p style="margin:0 0 6px;">You received this email because you subscribed to updates from ${brand}.</p>
        <p style="margin:0;">
          <a href="${unsubSafe}" style="color:#111111;text-decoration:underline;">Unsubscribe</a>
        </p>
      </div>
    </div>
  </body>
</html>`;

  const textParts = [
    params.brandName || 'ZORVIQUE',
    '',
    params.campaign.subject,
    '',
    params.campaign.bodyText,
  ];
  if (product) {
    textParts.push('', `Featured: ${product.name} — PKR ${Math.round(product.pricePkr).toLocaleString('en-US')}`);
  }
  if (safeCtaUrl && params.campaign.ctaLabel?.trim()) {
    textParts.push('', `${params.campaign.ctaLabel.trim()}: ${safeCtaUrl}`);
  }
  textParts.push('', `Unsubscribe: ${params.unsubscribeUrl}`);

  return { html, text: textParts.join('\n') };
}
