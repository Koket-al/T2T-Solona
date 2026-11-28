import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

// Create transporter for local Gmail SMTP fallback (blocked on Render Free tier; works locally or on paid Render)
export const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
});

export const sender = {
  email: process.env.BREVO_SENDER_EMAIL || process.env.GMAIL_USER,
  name: process.env.EMAIL_SENDER_NAME || "T2T",
};

async function sendViaBrevoApi(emailData) {
  const apiKey = (process.env.BREVO_API_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || process.env.GMAIL_USER || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  const senderName = (process.env.EMAIL_SENDER_NAME || "T2T").trim();

  if (apiKey.startsWith("xsmtpsib-")) {
    throw new Error(
      "Wrong Brevo key type: xsmtpsib-... is an SMTP key. Generate a REST API key (starts with xkeysib-...) under Brevo Settings -> SMTP & API -> API Keys."
    );
  }

  if (!senderEmail) {
    throw new Error("Sender email is missing. Set BREVO_SENDER_EMAIL or GMAIL_USER.");
  }

  const payload = {
    sender: { name: senderName, email: senderEmail },
    to: emailData.to.map((r) => ({
      email: r.email,
      ...(r.name ? { name: r.name } : {}),
    })),
    subject: emailData.subject,
    ...(emailData.html ? { htmlContent: emailData.html } : { textContent: emailData.text || "" }),
  };

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Brevo API error (${response.status}): ${data?.message || response.statusText}`);
  }

  console.log("Email sent via Brevo HTTPS API. Message ID:", data.messageId);
  return { messageId: data.messageId, provider: "brevo" };
}

// Unified sender used across auth emails: uses Brevo HTTPS API (port 443) when BREVO_API_KEY is set,
// otherwise falls back to Nodemailer Gmail SMTP.
export const mailtrapClient = {
  send: async (emailData) => {
    try {
      if (process.env.NODE_ENV === "test") {
        return { messageId: "test-skipped", accepted: emailData.to.map((r) => r.email) };
      }

      if (process.env.BREVO_API_KEY && process.env.BREVO_API_KEY.trim()) {
        return await sendViaBrevoApi(emailData);
      }

      if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
        throw new Error(
          "Email service not configured (set BREVO_API_KEY on Render, or GMAIL_USER + GMAIL_APP_PASSWORD locally)."
        );
      }

      const activeSenderEmail = process.env.GMAIL_USER;
      const mailOptions = {
        from: `"${sender.name}" <${activeSenderEmail}>`,
        to: emailData.to.map((recipient) => recipient.email).join(", "),
        subject: emailData.subject,
        html: emailData.html,
        text: emailData.text || (emailData.html ? emailData.html.replace(/<[^>]*>/g, "") : "No content"),
      };

      console.log("Sending email via SMTP:", {
        from: mailOptions.from,
        to: mailOptions.to,
        subject: mailOptions.subject,
      });

      const result = await transporter.sendMail(mailOptions);
      console.log("Email sent successfully. Message ID:", result.messageId);
      return result;
    } catch (error) {
      console.error("Error sending email:", error.message);
      throw error;
    }
  },
};
