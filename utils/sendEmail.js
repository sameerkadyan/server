const RESEND_API_KEY = require("../config/resend");

const sendEmail = async (to, subject, html) => {
    try {
        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${RESEND_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                from: "My App <onboarding@resend.dev>",
                to: [to],
                subject,
                html
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Email sending failed");
        }

        return data;

    } catch (error) {
        console.error("Resend Error:", error.message);
        throw error;
    }
};

module.exports = sendEmail;