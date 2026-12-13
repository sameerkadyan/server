
const resend = require("../config/resend");

const sendEmail = async (to, subject, html) => {
    try {
        const { data, error } = await resend.emails.send({
            from: "My App <onboarding@resend.dev>",
            to: [to],
            subject: subject,
            html: html
        });

        if (error) {
            console.error("Resend API Error:", error);
            throw new Error(error.message || "Email sending failed");
        }

        console.log("Email sent successfully:", data);

        return data;

    } catch (error) {
        console.error("Email Sending Failed:", error.message);
        throw error;
    }
};

module.exports = sendEmail;
