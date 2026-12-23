import nodemailer from 'nodemailer';
import { sanitizePostgresErrorMessage } from '../db/index';

export type EmailDeliveryState = 'SMTP_ACCEPTED' | 'SMTP_SIMULATED' | 'SMTP_FAILED';

export interface EmailResult {
  success: boolean;
  simulated: boolean;
  deliveryState: EmailDeliveryState;
  messageId?: string;
  previewUrl?: string;
  targetUrl?: string;
  error?: string;
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHrefUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return escapeHtml(parsed.toString());
    }
  } catch {
    // Fallback below
  }
  return '#';
}

// In-memory record strictly restricted to NODE_ENV === 'test'
let lastSentEmail: {
  to: string;
  subject: string;
  type: 'PASSWORD_RESET' | 'EMAIL_VERIFICATION';
  targetUrl: string;
  html?: string;
  timestamp: string;
} | null = null;

function isTestEnvironment(): boolean {
  return process.env.NODE_ENV?.trim().toLowerCase() === 'test';
}

export function getLastSentEmail() {
  if (!isTestEnvironment()) {
    return null;
  }
  return lastSentEmail;
}

export function clearLastSentEmail() {
  lastSentEmail = null;
}

export type SmtpReadinessState =
  | 'SMTP_SIMULATED'
  | 'SMTP_CONFIGURED'
  | 'SMTP_CONNECTION_VERIFIED'
  | 'EMAIL_DELIVERY_CONFIRMED';

export interface SmtpStatusSummary {
  state: 'SMTP_SIMULATED' | 'SMTP_CONFIGURED';
  configured: boolean;
  hostConfigured: boolean;
  portConfigured: boolean;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  userConfigured: boolean;
  passConfigured: boolean;
  fromConfigured: boolean;
  publicAppUrlConfigured: boolean;
  appBaseUrlConfigured: boolean;
  csrfAllowedOriginsConfigured: boolean;
  /**
   * Static env inspection can NEVER confirm real external inbox receipt.
   * EMAIL_DELIVERY_CONFIRMED requires verified real inbox delivery proof.
   */
  emailDeliveryConfirmed: false;
}

export interface SmtpVerifyResult {
  state: Exclude<SmtpReadinessState, 'EMAIL_DELIVERY_CONFIRMED'>;
  verified: boolean;
  reason?: string;
  error?: string;
}

export function sanitizeEmailErrorMessage(err: unknown): string {
  const base = sanitizePostgresErrorMessage(err);
  return base
    .replace(/([?&]token=)[^&\s'"<>]+/gi, '$1[REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/(auth\s+(?:plain|login)\s+)[^\r\n]+/gi, '$1[REDACTED]')
    .replace(/(pass(?:word)?\s*[:=]\s*)[^\s,;]+/gi, '$1[REDACTED]');
}

function resolveSmtpPort(rawPort?: string): number {
  const parsed = rawPort ? Number.parseInt(rawPort.trim(), 10) : 587;
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    return 587;
  }
  return parsed;
}

export function getSmtpStatus(env: NodeJS.ProcessEnv = process.env): SmtpStatusSummary {
  const hostConfigured = Boolean(env.SMTP_HOST?.trim());
  const portConfigured = Boolean(env.SMTP_PORT?.trim());
  const userConfigured = Boolean(env.SMTP_USER?.trim());
  const passConfigured = Boolean(env.SMTP_PASS?.trim());
  const fromConfigured = Boolean(env.SMTP_FROM?.trim());
  const publicAppUrlConfigured = Boolean(env.PUBLIC_APP_URL?.trim());
  const appBaseUrlConfigured = Boolean(env.PUBLIC_APP_URL?.trim() || env.APP_URL?.trim());
  const csrfAllowedOriginsConfigured = Boolean(env.CSRF_ALLOWED_ORIGINS?.trim());
  const port = resolveSmtpPort(env.SMTP_PORT);
  const secure = port === 465;
  const requireTLS = !secure;
  const configured = hostConfigured && userConfigured && passConfigured;

  return {
    state: configured ? 'SMTP_CONFIGURED' : 'SMTP_SIMULATED',
    configured,
    hostConfigured,
    portConfigured,
    port,
    secure,
    requireTLS,
    userConfigured,
    passConfigured,
    fromConfigured,
    publicAppUrlConfigured,
    appBaseUrlConfigured,
    csrfAllowedOriginsConfigured,
    emailDeliveryConfirmed: false,
  };
}

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const port = resolveSmtpPort(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (host && user && pass) {
    const secure = port === 465;
    return nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      tls: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true,
      },
      auth: { user, pass },
    });
  }

  return null;
}

function isProductionEnvironment(): boolean {
  return process.env.NODE_ENV?.trim().toLowerCase() === 'production';
}

function closeTransporterSafely(transporter: ReturnType<typeof getTransporter>): void {
  if (!transporter) return;
  const closable = transporter as unknown as { close?: () => void };
  if (typeof closable.close === 'function') {
    try {
      closable.close();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export async function verifySmtpConnection(): Promise<SmtpVerifyResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      state: 'SMTP_SIMULATED',
      verified: false,
      reason: 'SMTP credentials not configured',
    };
  }

  try {
    await transporter.verify();
    return {
      state: 'SMTP_CONNECTION_VERIFIED',
      verified: true,
    };
  } catch (err) {
    return {
      state: 'SMTP_CONFIGURED',
      verified: false,
      error: sanitizeEmailErrorMessage(err),
    };
  } finally {
    closeTransporterSafely(transporter);
  }
}

export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
}: {
  to: string;
  name: string;
  resetUrl: string;
}): Promise<EmailResult> {
  const from = process.env.SMTP_FROM?.trim() || '"CodePath Security" <no-reply@codepath.id>';
  const subject = 'Atur Ulang Kata Sandi Akun CodePath Anda';
  const safeName = escapeHtml(name);
  const safeResetHref = sanitizeHrefUrl(resetUrl);
  const safeResetDisplay = escapeHtml(resetUrl);
  const safeSubject = escapeHtml(subject);

  const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeSubject}</title>
  <style>
    body { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #F7F1E5; margin: 0; padding: 24px; color: #263B35; }
    .card { max-width: 540px; margin: 0 auto; background: #FFFFFF; border-radius: 20px; border: 1px solid #D8B995; padding: 36px 32px; box-shadow: 0 4px 20px rgba(139, 101, 74, 0.08); }
    .header { text-align: center; margin-bottom: 24px; }
    .title { font-size: 22px; font-weight: 800; color: #263B35; margin: 12px 0 6px; }
    .subtitle { font-size: 13px; color: #8B654A; }
    .btn { display: inline-block; background-color: #263B35; color: #F7F1E5 !important; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 12px; margin: 24px 0; text-align: center; }
    .notice { background: #FAF6EE; border: 1px solid #E8D9C5; border-radius: 12px; padding: 14px; font-size: 12px; color: #605043; line-height: 1.5; margin: 20px 0; }
    .footer { font-size: 11px; color: #8B654A; text-align: center; margin-top: 28px; border-top: 1px solid #E8D9C5; padding-top: 18px; }
    .url-box { word-break: break-all; font-family: monospace; font-size: 11px; background: #FAF6EE; padding: 8px 12px; border-radius: 8px; color: #263B35; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div style="font-size: 32px; margin-bottom: 8px;">🦫</div>
      <div class="title">CodePath Workspace</div>
      <div class="subtitle">Permintaan Pemulihan Kata Sandi Akun</div>
    </div>
    
    <p>Halo <strong>${safeName}</strong>,</p>
    <p>Kami menerima permintaan untuk menyetel ulang kata sandi akun CodePath Anda. Klik tombol di bawah ini untuk membuat kata sandi baru:</p>
    
    <div style="text-align: center;">
      <a href="${safeResetHref}" class="btn" target="_blank" rel="noopener noreferrer">Atur Ulang Kata Sandi Saya</a>
    </div>

    <div class="notice">
      ⏱️ <strong>Penting:</strong> Tautan pemulihan ini bersifat rahasia dan hanya berlaku selama <strong>30 menit</strong> untuk 1 kali penggunaan. Jika Anda tidak pernah meminta perubahan kata sandi, silakan abaikan email ini.
    </div>

    <p style="font-size: 12px; color: #605043; margin-top: 16px;">Jika tombol di atas tidak dapat diklik, salin dan tempel tautan berikut ke peramban web Anda:</p>
    <div class="url-box">${safeResetDisplay}</div>

    <div class="footer">
      &copy; ${new Date().getFullYear()} CodePath — Platform Belajar Coding Interaktif.<br>
      Pesan ini dikirimkan otomatis oleh sistem keamanan akun CodePath.
    </div>
  </div>
</body>
</html>
  `;

  const text = `Halo ${name},\n\nKami menerima permintaan untuk mengatur ulang kata sandi akun CodePath Anda.\nBuka tautan berikut untuk membuat kata sandi baru (berlaku 30 menit):\n\n${resetUrl}\n\nJika Anda tidak meminta pengaturan ulang ini, abaikan pesan ini.`;

  if (isTestEnvironment()) {
    lastSentEmail = {
      to,
      subject,
      type: 'PASSWORD_RESET',
      targetUrl: resetUrl,
      html,
      timestamp: new Date().toISOString(),
    };
  } else {
    lastSentEmail = null;
  }

  const transporter = getTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
      });
      const rejected = Array.isArray((info as { rejected?: unknown[] })?.rejected)
        ? (info as { rejected: unknown[] }).rejected
        : [];
      const accepted = Array.isArray((info as { accepted?: unknown[] })?.accepted)
        ? (info as { accepted: unknown[] }).accepted
        : [];
      if (rejected.length > 0 && accepted.length === 0) {
        console.error('[EmailService] SMTP rejected password reset recipient.');
        return {
          success: false,
          simulated: false,
          deliveryState: 'SMTP_FAILED',
          error: 'SMTP recipient rejected',
          targetUrl: resetUrl,
        };
      }
      return {
        success: true,
        simulated: false,
        deliveryState: 'SMTP_ACCEPTED',
        messageId: info?.messageId,
        targetUrl: resetUrl,
      };
    } catch (err: any) {
      console.error(
        '[EmailService] SMTP error sending password reset:',
        sanitizeEmailErrorMessage(err)
      );
      return {
        success: false,
        simulated: false,
        deliveryState: 'SMTP_FAILED',
        error: 'SMTP delivery failed',
        targetUrl: resetUrl,
      };
    } finally {
      closeTransporterSafely(transporter);
    }
  }

  if (isProductionEnvironment()) {
    console.error(
      '[EmailService] SMTP is not configured in production; refusing simulated password reset email.'
    );
    return {
      success: false,
      simulated: false,
      deliveryState: 'SMTP_FAILED',
      error: 'SMTP is not configured in production',
      targetUrl: resetUrl,
    };
  }

  // Redacted log in simulated mode: never print recipient PII or secret reset tokens to stdout
  console.log('[EmailService] Simulated password reset email queued (SMTP not configured; token redacted).');

  return { success: true, simulated: true, deliveryState: 'SMTP_SIMULATED', targetUrl: resetUrl };
}

export async function sendVerificationEmail({
  to,
  name,
  verifyUrl,
}: {
  to: string;
  name: string;
  verifyUrl: string;
}): Promise<EmailResult> {
  const from = process.env.SMTP_FROM?.trim() || '"CodePath Akun" <no-reply@codepath.id>';
  const subject = 'Verifikasi Alamat Email Akun CodePath Anda';

  let token = '';
  try {
    const parsed = new URL(verifyUrl);
    token = parsed.searchParams.get('token') || '';
  } catch {}

  const safeName = escapeHtml(name);
  const safeVerifyHref = sanitizeHrefUrl(verifyUrl);
  const safeVerifyDisplay = escapeHtml(verifyUrl);
  const safeToken = escapeHtml(token);
  const safeSubject = escapeHtml(subject);

  const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeSubject}</title>
  <style>
    body { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #F7F1E5; margin: 0; padding: 24px; color: #263B35; }
    .card { max-width: 540px; margin: 0 auto; background: #FFFFFF; border-radius: 20px; border: 1px solid #D8B995; padding: 36px 32px; box-shadow: 0 4px 20px rgba(139, 101, 74, 0.08); }
    .header { text-align: center; margin-bottom: 24px; }
    .title { font-size: 22px; font-weight: 800; color: #263B35; margin: 12px 0 6px; }
    .subtitle { font-size: 13px; color: #8B654A; }
    .btn { display: inline-block; background-color: #263B35; color: #F7F1E5 !important; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 12px; margin: 24px 0; text-align: center; }
    .notice { background: #FAF6EE; border: 1px solid #E8D9C5; border-radius: 12px; padding: 14px; font-size: 12px; color: #605043; line-height: 1.5; margin: 20px 0; }
    .token-box { background: #FAF6EE; border: 1px dashed #D8B995; border-radius: 12px; padding: 16px; margin: 20px 0; text-align: center; }
    .token-code { font-family: monospace; font-size: 13px; font-weight: 700; color: #263B35; word-break: break-all; background: #FFFFFF; padding: 10px 14px; border-radius: 8px; border: 1px solid #E8D9C5; user-select: all; }
    .footer { font-size: 11px; color: #8B654A; text-align: center; margin-top: 28px; border-top: 1px solid #E8D9C5; padding-top: 18px; }
    .url-box { word-break: break-all; font-family: monospace; font-size: 11px; background: #FAF6EE; padding: 8px 12px; border-radius: 8px; color: #263B35; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div style="font-size: 32px; margin-bottom: 8px;">🌱</div>
      <div class="title">Selamat Datang di CodePath!</div>
      <div class="subtitle">Verifikasi Alamat Email Akun Belajar Anda</div>
    </div>
    
    <p>Halo <strong>${safeName}</strong>,</p>
    <p>Terima kasih telah bergabung dengan komunitas belajar pemrograman CodePath bersama Rara si Capybara. Silakan klik tombol di bawah untuk memverifikasi akun Anda:</p>
    
    <div style="text-align: center;">
      <a href="${safeVerifyHref}" class="btn" target="_blank" rel="noopener noreferrer">Verifikasi Email Saya</a>
    </div>

    <div class="notice">
      🔒 <strong>Informasi:</strong> Tautan verifikasi ini berlaku selama <strong>24 jam</strong>. Memverifikasi email memastikan progres belajar, pencapaian kuis, saldo koin, dan kustomisasi maskot Anda selalu terlindungi dengan aman.
    </div>

    ${safeToken ? `
    <div class="token-box">
      <div style="font-size: 11px; font-weight: 700; color: #8B654A; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">Kode Verifikasi Manual (Alternatif)</div>
      <div class="token-code">${safeToken}</div>
      <div style="font-size: 11px; color: #605043; margin-top: 8px; line-height: 1.4;">Jika tombol verifikasi di atas tidak dapat diklik atau membuka peramban lain, salin kode di atas dan tempelkan pada menu <strong>'Masukkan Kode'</strong> di banner navigasi CodePath.</div>
    </div>` : ''}

    <p style="font-size: 12px; color: #605043; margin-top: 16px;">Jika tombol di atas tidak dapat diklik, salin dan tempel tautan berikut ke peramban web Anda:</p>
    <div class="url-box">${safeVerifyDisplay}</div>

    <div class="footer">
      &copy; ${new Date().getFullYear()} CodePath — Platform Belajar Coding Interaktif.<br>
      Pesan ini dikirimkan otomatis oleh sistem akun CodePath.
    </div>
  </div>
</body>
</html>
  `;

  const text = `Halo ${name},\n\nTerima kasih telah mendaftar di CodePath!\nSilakan buka tautan berikut untuk memverifikasi alamat email akun Anda (berlaku 24 jam):\n\n${verifyUrl}${token ? `\n\nAtau gunakan Kode Verifikasi Manual berikut di dalam aplikasi CodePath:\n${token}` : ''}\n\nSelamat belajar koding!`;

  if (isTestEnvironment()) {
    lastSentEmail = {
      to,
      subject,
      type: 'EMAIL_VERIFICATION',
      targetUrl: verifyUrl,
      html,
      timestamp: new Date().toISOString(),
    };
  } else {
    lastSentEmail = null;
  }

  const transporter = getTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
      });
      const rejected = Array.isArray((info as { rejected?: unknown[] })?.rejected)
        ? (info as { rejected: unknown[] }).rejected
        : [];
      const accepted = Array.isArray((info as { accepted?: unknown[] })?.accepted)
        ? (info as { accepted: unknown[] }).accepted
        : [];
      if (rejected.length > 0 && accepted.length === 0) {
        console.error('[EmailService] SMTP rejected verification email recipient.');
        return {
          success: false,
          simulated: false,
          deliveryState: 'SMTP_FAILED',
          error: 'SMTP recipient rejected',
          targetUrl: verifyUrl,
        };
      }
      return {
        success: true,
        simulated: false,
        deliveryState: 'SMTP_ACCEPTED',
        messageId: info?.messageId,
        targetUrl: verifyUrl,
      };
    } catch (err: any) {
      console.error(
        '[EmailService] SMTP error sending email verification:',
        sanitizeEmailErrorMessage(err)
      );
      return {
        success: false,
        simulated: false,
        deliveryState: 'SMTP_FAILED',
        error: 'SMTP delivery failed',
        targetUrl: verifyUrl,
      };
    } finally {
      closeTransporterSafely(transporter);
    }
  }

  if (isProductionEnvironment()) {
    console.error(
      '[EmailService] SMTP is not configured in production; refusing simulated verification email.'
    );
    return {
      success: false,
      simulated: false,
      deliveryState: 'SMTP_FAILED',
      error: 'SMTP is not configured in production',
      targetUrl: verifyUrl,
    };
  }

  // Redacted log in simulated mode: never print recipient PII or secret verification tokens to stdout
  console.log('[EmailService] Simulated verification email queued (SMTP not configured; token redacted).');

  return { success: true, simulated: true, deliveryState: 'SMTP_SIMULATED', targetUrl: verifyUrl };
}
