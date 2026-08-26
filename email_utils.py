"""
Sends password-reset and OTP verification emails via SMTP. Configure via .env:
  SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, FRONTEND_URL

If SMTP isn't configured (e.g. local dev), the email is printed to the
server console instead of sent, so the flow still works end-to-end.

Both emails are sent as multipart/alternative (plain text + styled HTML),
so clients that render HTML (Gmail, Outlook, etc.) get the branded
"badge + big code box" look, while anything that only reads plain text
still gets a perfectly usable fallback.
"""
import os
import smtplib
import ssl
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

BRAND_NAME = os.getenv("BRAND_NAME", "GlobalTech Policy Assistant")
BRAND_ACCENT = "#4f46e5"  # indigo — matches the app's accent gradient


def _send_via_smtp(smtp_host, smtp_port, smtp_user, smtp_password, from_email, to_email, msg):
    """Port 465 uses implicit SSL from the start; port 587 uses STARTTLS
    (plain connection upgraded to TLS). Using the wrong one for a given
    port is a common cause of silent timeouts."""
    if smtp_port == 465:
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=10, context=context) as server:
            server.login(smtp_user, smtp_password)
            server.sendmail(from_email, [to_email], msg.as_string())
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.sendmail(from_email, [to_email], msg.as_string())


def _base_html_shell(badge_text: str, heading: str, body_html: str) -> str:
    """Wraps `body_html` in the shared card layout — rounded white card,
    centered pill badge, bold heading — used by every transactional email
    so the branding stays consistent if we add more email types later."""
    return f"""\
<!DOCTYPE html>
<html>
  <body style="margin:0; padding:32px 16px; background:#f3f5f9;
               font-family:'Segoe UI', Helvetica, Arial, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width:520px;"
                 cellpadding="0" cellspacing="0">
            <tr>
              <td style="background:#ffffff; border-radius:16px; padding:40px 36px;
                         box-shadow:0 12px 32px -12px rgba(15,23,42,0.15);
                         text-align:center;">

                <span style="display:inline-block; padding:6px 16px; border-radius:20px;
                             background:rgba(79,70,229,0.1); color:{BRAND_ACCENT};
                             font-size:12px; font-weight:700; letter-spacing:0.06em;
                             text-transform:uppercase; margin-bottom:24px;">
                  {badge_text}
                </span>

                <h1 style="margin:0 0 24px; font-size:22px; font-weight:700;
                           color:#10151f; letter-spacing:-0.01em;">
                  {heading}
                </h1>

                <div style="text-align:left; color:#334155; font-size:15px; line-height:1.6;">
                  {body_html}
                </div>

              </td>
            </tr>
            <tr>
              <td style="padding:20px 8px 0; text-align:center;
                         color:#94a3b8; font-size:12px;">
                &copy; {BRAND_NAME}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>"""


def _otp_html(to_email: str, otp_code: str) -> str:
    spaced_code = " ".join(otp_code)  # "987024" -> "9 8 7 0 2 4", matches the boxed look
    body = f"""\
      <p style="margin:0 0 4px;">Hello,</p>
      <p style="margin:0 0 20px;">
        Use the following verification code to complete your student registration:
      </p>

      <div style="border:1.5px dashed {BRAND_ACCENT}; border-radius:12px;
                  background:rgba(79,70,229,0.05); padding:20px; text-align:center;
                  margin:0 0 20px;">
        <span style="font-size:32px; font-weight:800; letter-spacing:6px;
                     color:{BRAND_ACCENT}; font-family:'Courier New', monospace;">
          {spaced_code}
        </span>
      </div>

      <p style="margin:0 0 20px; text-align:center; color:#64748b; font-size:13px;">
        This code will expire in 10 minutes.
      </p>

      <hr style="border:none; border-top:1px solid #e2e8f0; margin:0 0 16px;" />

      <p style="margin:0; text-align:center; color:#94a3b8; font-size:12px;">
        If you did not request this account, you can safely ignore this email.
      </p>
    """
    return _base_html_shell("EMAIL VERIFICATION", f"{BRAND_NAME}", body)


def _reset_html(reset_link: str) -> str:
    body = f"""\
      <p style="margin:0 0 4px;">Hello,</p>
      <p style="margin:0 0 24px;">
        We received a request to reset your {BRAND_NAME} password.
        Click the button below to choose a new one — this link expires in 30 minutes.
      </p>

      <div style="text-align:center; margin:0 0 24px;">
        <a href="{reset_link}"
           style="display:inline-block; padding:13px 28px; border-radius:10px;
                  background:{BRAND_ACCENT}; color:#ffffff; font-weight:700;
                  font-size:14px; text-decoration:none;">
          Reset your password
        </a>
      </div>

      <p style="margin:0 0 20px; text-align:center; color:#64748b; font-size:12px;
                word-break:break-all;">
        Or paste this link into your browser:<br />
        <a href="{reset_link}" style="color:{BRAND_ACCENT};">{reset_link}</a>
      </p>

      <hr style="border:none; border-top:1px solid #e2e8f0; margin:0 0 16px;" />

      <p style="margin:0; text-align:center; color:#94a3b8; font-size:12px;">
        If you didn't request this, you can safely ignore this email.
      </p>
    """
    return _base_html_shell("PASSWORD RESET", f"{BRAND_NAME}", body)


def send_reset_email(to_email: str, reset_token: str) -> None:
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")
    reset_link = f"{frontend_url}/reset-password?token={reset_token}"

    smtp_host = os.getenv("SMTP_HOST")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")
    from_email = os.getenv("SMTP_FROM", smtp_user)

    if not smtp_host or not smtp_user:
        print(f"[DEV MODE — no SMTP configured] Password reset link for {to_email}:\n{reset_link}")
        return

    plain_body = f"""Hello,

We received a request to reset your {BRAND_NAME} password.

Reset your password here (link expires in 30 minutes):
{reset_link}

If you didn't request this, you can safely ignore this email.

— {BRAND_NAME}
"""

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"Reset your {BRAND_NAME} password"
    msg["From"] = from_email
    msg["To"] = to_email
    # Plain text part first, HTML part second — email clients render the
    # LAST part they understand, so HTML-capable clients show the styled
    # version while plain-text clients fall back to the first part.
    msg.attach(MIMEText(plain_body, "plain"))
    msg.attach(MIMEText(_reset_html(reset_link), "html"))

    try:
        _send_via_smtp(smtp_host, smtp_port, smtp_user, smtp_password, from_email, to_email, msg)
    except Exception as e:
        # Don't leak SMTP errors to the client; log server-side instead.
        print(f"Failed to send reset email to {to_email}: {e}")


def send_otp_email(to_email: str, otp_code: str) -> None:
    """Sends the 6-digit signup verification code as a styled HTML email
    (badge + big boxed code, matching the app's branding), with the same
    dev-mode console fallback as send_reset_email so local dev works
    without SMTP configured.
    """
    smtp_host = os.getenv("SMTP_HOST")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")
    from_email = os.getenv("SMTP_FROM", smtp_user)

    if not smtp_host or not smtp_user:
        print(f"[DEV MODE — no SMTP configured] Signup verification code for {to_email}: {otp_code}")
        return

    plain_body = f"""Hello,

Your {BRAND_NAME} verification code is:

    {otp_code}

Enter this code to finish creating your account. It expires in 10 minutes.

If you didn't request this, you can safely ignore this email.

— {BRAND_NAME}
"""

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"Your {BRAND_NAME} verification code"
    msg["From"] = from_email
    msg["To"] = to_email
    msg.attach(MIMEText(plain_body, "plain"))
    msg.attach(MIMEText(_otp_html(to_email, otp_code), "html"))

    try:
        _send_via_smtp(smtp_host, smtp_port, smtp_user, smtp_password, from_email, to_email, msg)
    except Exception as e:
        print(f"Failed to send OTP email to {to_email}: {e}")