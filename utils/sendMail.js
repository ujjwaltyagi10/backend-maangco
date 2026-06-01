import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

const sendMail = async ({ to, subject, html }) => {
  try {
    console.log("📧 Sending email via Bravo API:", { to, subject });

    if (!to) {
      console.error("❌ No recipient email address provided.");
      throw new Error("Recipient email is missing.");
    }

    const response = await axios.post(
      "https://api.brevo.com/v3/smtp/email",
      {
        sender: { name: "LCAuth", email: process.env.SENDER_EMAIL },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      },
      {
        headers: {
          "api-key": process.env.BRAVO_API_KEY,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      }
    );

    console.log("✅ Email sent:", response.data);
    return response.data;
  } catch (error) {
    console.error("❌ Bravo API Email Error:", error?.response?.data || error);
    throw new Error("Email sending failed via Bravo API");
  }
};

export default sendMail;
