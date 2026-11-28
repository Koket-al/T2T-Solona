import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

// Create transporter for Gmail
export const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
});

export const sender = {
    email: process.env.GMAIL_USER,
    name: "T2T",
};

// Keep the same interface for easy replacement
export const mailtrapClient = {
    send: async (emailData) => {
        try {
            if (process.env.NODE_ENV === "test") {
                return { messageId: "test-skipped", accepted: emailData.to.map((r) => r.email) };
            }
            if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
                throw new Error("Email service not configured (missing GMAIL_USER or GMAIL_APP_PASSWORD).");
            }
            console.log('Preparing to send email to:', emailData.to);
            
            const mailOptions = {
                from: `"${sender.name}" <${sender.email}>`,
                to: emailData.to.map(recipient => recipient.email).join(', '),
                subject: emailData.subject,
                html: emailData.html,
                // FIXED: Safe check for html before using replace
                text: emailData.text || (emailData.html ? emailData.html.replace(/<[^>]*>/g, '') : 'No content'),
            };

            console.log('Sending email with options:', {
                from: mailOptions.from,
                to: mailOptions.to,
                subject: mailOptions.subject
            });

            const result = await transporter.sendMail(mailOptions);
            console.log('Email sent successfully. Message ID:', result.messageId);
            return result;
        } catch (error) {
            console.error('Error sending email:', error.message);
            throw error;
        }
    }
};