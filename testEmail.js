const sendEmail = require("./utils/sendEmail");

const test = async () => {
    try {
        await sendEmail(
            "gulshansameer51@gmail.com",
            "Resend Test",
            "<h2>Resend is working!</h2><p>Your email setup is successful.</p>"
        );

        console.log("Email sent successfully!");

    } catch (error) {
        console.log(error.message);
    }
};

test();