
const express = require("express");
const router = express.Router();

const {
    register,
    verifyOTP,
    resendOTP,
    login
} = require("../controllers/authController");

const authMiddleware = require("../middleware/authMiddleware");

// Registration and email verification
router.post("/register", register);
router.post("/verify-otp", verifyOTP);
router.post("/resend-otp", resendOTP);

// Login
router.post("/login", login);

// Protected profile route
router.get("/profile", authMiddleware, (req, res) => {
    res.status(200).json({
        success: true,
        message: "You are authenticated!",
        userId: req.userId
    });
});

module.exports = router;
