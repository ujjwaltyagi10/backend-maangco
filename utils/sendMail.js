import { Resend } from "resend";
import dotenv from "dotenv";
dotenv.config();

const resend = new Resend(process.env.RESEND_API_KEY);

const sendMail = async ({ to, subject, html }) => {
  try {
    if (!to) {
      throw new Error("Recipient email is missing.");
    }

    const { data, error } = await resend.emails.send({
      from: `MAANGco <${process.env.SENDER_EMAIL}>`,
      to: [to],
      subject,
      html,
    });

    if (error) {
      throw new Error(error.message);
    }

    return data;
  } catch (error) {
    console.error("Resend email error:", error?.message || error);
    throw new Error("Email sending failed");
  }
};

export default sendMail;
