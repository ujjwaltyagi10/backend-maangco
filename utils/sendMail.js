import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

const sendMail = async ({ to, subject, html }) => {
  try {
    if (!to) throw new Error("Recipient email is missing.");

    const response = await axios.post(
      "https://api.brevo.com/v3/smtp/email",
      {
        sender: { name: "MAANGco", email: process.env.SENDER_EMAIL },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      },
      {
        headers: {
          "api-key": process.env.BREVO_API_KEY,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      },
    );

    return response.data;
  } catch (error) {
    console.error("Brevo email error:", error?.response?.data || error.message);
    throw new Error("Email sending failed");
  }
};

export default sendMail;
