use crate::config::Config;
use crate::utils::json::escape_html;
use chrono::Datelike;
use lettre::{
    message::header::ContentType,
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};

pub async fn send_email(config: &Config, to: &str, subject: &str, html: String) -> Result<(), String> {
    if config.gmail_password.trim().is_empty() {
        return Err("SMTP password (gmail_password) is not configured".to_string());
    }

    let from_header = format!("Accusoft <{}>", config.gmail_user);
    let email = Message::builder()
        .from(from_header.parse().map_err(|e| format!("Invalid sender: {e}"))?)
        .to(to.parse().map_err(|e| format!("Invalid recipient: {e}"))?)
        .subject(subject)
        .header(ContentType::TEXT_HTML)
        .body(html)
        .map_err(|e| format!("Failed to build email: {e}"))?;

    let creds = Credentials::new(config.gmail_user.clone(), config.gmail_password.clone());
    let mailer: AsyncSmtpTransport<Tokio1Executor> =
        AsyncSmtpTransport::<Tokio1Executor>::relay("smtp.gmail.com")
            .map_err(|e| format!("SMTP relay error: {e}"))?
            .credentials(creds)
            .build();

    mailer
        .send(email)
        .await
        .map_err(|e| format!("Failed to send email: {e}"))?;

    Ok(())
}

pub fn verification_otp_html(name: &str, otp: &str, app_url: &str) -> String {
    let year = chrono::Utc::now().year();
    let safe_name = escape_html(if name.trim().is_empty() { "Valued User" } else { name });
    let otp_cells: String = otp
        .chars()
        .map(|d| format!(r#"<td style="padding:0 4px;"><div style="width:44px;height:52px;line-height:52px;font-size:28px;font-weight:800;color:#0070F3;background:#EFF6FF;border:2px solid #BFDBFE;border-radius:12px;text-align:center;font-family:Consolas,monospace;">{}</div></td>"#, d))
        .collect();

    format!(
        r#"<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your Verification Code — Accusoft</title></head><body style="margin:0;padding:0;background:#0B1426;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#334155;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0B1426;padding:32px 12px;"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:20px;overflow:hidden;"><tr><td align="center" style="background:linear-gradient(135deg,#0B1B3D,#0F172A);padding:28px;border-bottom:3px solid #0070F3;"><span style="font-size:28px;font-weight:900;color:#fff;">Accu<span style="color:#0070F3;">soft</span></span><div style="font-size:10px;font-weight:700;letter-spacing:2px;color:#94A3B8;margin-top:4px;">EMAIL VERIFICATION</div></td></tr><tr><td style="padding:36px 28px;text-align:center;"><h1 style="margin:0 0 10px;font-size:22px;color:#0F172A;">Verify Your Email</h1><p style="margin:0 0 16px;font-size:15px;">Hi <strong>{safe_name}</strong>,</p><p style="margin:0 0 22px;font-size:14px;color:#475569;">Enter this 6-digit verification code to activate your Accusoft account:</p><table role="presentation" align="center" cellspacing="0" cellpadding="0" style="margin:20px auto;"><tr>{otp_cells}</tr></table><p style="margin:18px 0 0;font-size:13px;color:#64748B;">This code expires in <strong>10 minutes</strong>.</p></td></tr><tr><td align="center" style="background:#F8FAFC;padding:18px;border-top:1px solid #E2E8F0;font-size:12px;color:#94A3B8;">&copy; {year} <a href="{app_url}" style="color:#64748B;text-decoration:none;">Accusoft</a> • All rights reserved.</td></tr></table></td></tr></table></body></html>"#
    )
}

pub fn reset_password_otp_html(name: &str, otp: &str, app_url: &str) -> String {
    let year = chrono::Utc::now().year();
    let safe_name = escape_html(if name.trim().is_empty() { "Valued User" } else { name });
    let otp_cells: String = otp
        .chars()
        .map(|d| format!(r#"<td style="padding:0 4px;"><div style="width:44px;height:52px;line-height:52px;font-size:28px;font-weight:800;color:#0070F3;background:#EFF6FF;border:2px solid #BFDBFE;border-radius:12px;text-align:center;font-family:Consolas,monospace;">{}</div></td>"#, d))
        .collect();

    format!(
        r#"<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Password Reset OTP — Accusoft</title></head><body style="margin:0;padding:0;background:#0B1426;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#334155;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0B1426;padding:32px 12px;"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:20px;overflow:hidden;"><tr><td align="center" style="background:linear-gradient(135deg,#0B1B3D,#0F172A);padding:28px;border-bottom:3px solid #0070F3;"><span style="font-size:28px;font-weight:900;color:#fff;">Accu<span style="color:#0070F3;">soft</span></span><div style="font-size:10px;font-weight:700;letter-spacing:2px;color:#94A3B8;margin-top:4px;">SECURE PASSWORD RESET</div></td></tr><tr><td style="padding:36px 28px;text-align:center;"><h1 style="margin:0 0 10px;font-size:22px;color:#0F172A;">Reset Your Password</h1><p style="margin:0 0 16px;font-size:15px;">Hi <strong>{safe_name}</strong>,</p><p style="margin:0 0 22px;font-size:14px;color:#475569;">Enter this 6-digit OTP code to verify your identity:</p><table role="presentation" align="center" cellspacing="0" cellpadding="0" style="margin:20px auto;"><tr>{otp_cells}</tr></table><p style="margin:18px 0 0;font-size:13px;color:#64748B;">This code expires in <strong>10 minutes</strong>.</p></td></tr><tr><td align="center" style="background:#F8FAFC;padding:18px;border-top:1px solid #E2E8F0;font-size:12px;color:#94A3B8;">&copy; {year} <a href="{app_url}" style="color:#64748B;text-decoration:none;">Accusoft</a> • All rights reserved.</td></tr></table></td></tr></table></body></html>"#
    )
}

pub fn reset_password_link_html(name: &str, reset_url: &str, app_url: &str) -> String {
    let year = chrono::Utc::now().year();
    let safe_name = escape_html(if name.trim().is_empty() { "Valued User" } else { name });
    format!(
        r#"<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Password Reset — Accusoft</title></head><body style="margin:0;padding:0;background:#0B1426;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#334155;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0B1426;padding:32px 12px;"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:20px;overflow:hidden;"><tr><td align="center" style="background:linear-gradient(135deg,#0B1B3D,#0F172A);padding:28px;border-bottom:3px solid #0070F3;"><span style="font-size:28px;font-weight:900;color:#fff;">Accu<span style="color:#0070F3;">soft</span></span></td></tr><tr><td style="padding:36px 28px;text-align:center;"><h1 style="margin:0 0 10px;font-size:22px;color:#0F172A;">Reset Your Password</h1><p style="margin:0 0 16px;">Hi <strong>{safe_name}</strong>,</p><p style="margin:0 0 24px;color:#475569;">Click the button below to choose a new password.</p><a href="{reset_url}" style="display:inline-block;padding:13px 28px;background:#0070F3;color:#fff;font-size:14px;font-weight:700;text-decoration:none;border-radius:10px;">Reset Password</a></td></tr><tr><td align="center" style="background:#F8FAFC;padding:18px;border-top:1px solid #E2E8F0;font-size:12px;color:#94A3B8;">&copy; {year} <a href="{app_url}" style="color:#64748B;text-decoration:none;">Accusoft</a> • All rights reserved.</td></tr></table></td></tr></table></body></html>"#
    )
}

pub fn verification_success_html(name: &str, app_url: &str) -> String {
    let safe_name = escape_html(if name.trim().is_empty() { "Valued User" } else { name });
    format!(
        r#"<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Email Verified — Accusoft</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B1426;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;"><div style="max-width:440px;width:100%;background:#fff;border-radius:18px;padding:36px 28px;text-align:center;"><div style="font-size:26px;font-weight:900;color:#0B1B3D;margin-bottom:16px;">Accu<span style="color:#0070F3;">soft</span></div><h1 style="margin:0 0 10px;font-size:22px;color:#0F172A;">Email Verified</h1><p style="margin:0 0 24px;font-size:14px;color:#475569;">Hi <strong>{safe_name}</strong>, your email address has been verified successfully.</p><a href="{app_url}/login" style="display:inline-block;padding:12px 26px;background:#0070F3;color:#fff;font-size:14px;font-weight:700;text-decoration:none;border-radius:10px;">Go to Sign In</a></div></body></html>"#
    )
}
