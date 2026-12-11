
const User = require("../models/User");
const PendingRegistration = require("../models/PendingRegistration");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const sendEmail = require("../utils/sendEmail");
const JWT_SECRET = require("../config/jwt");

// OTP configuration
const OTP_EXPIRY_MINUTES = 5;
const OTP_RESEND_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;

// Generate JWT Token
const generateToken = (userId) => {
    return jwt.sign(
        { id: userId },
        JWT_SECRET,
        { expiresIn: "7d" }
    );
};

// Generate secure 6-digit OTP
const generateOTP = () => {
    return crypto.randomInt(100000, 1000000).toString();
};

// Hash OTP
const hashOTP = (otp) => {
    return crypto
        .createHash("sha256")
        .update(otp)
        .digest("hex");
};

// Send OTP email
const sendOTPEmail = async (email, otp) => {
    const html = `
        <div style="font-family: Arial, sans-serif;">
            <h2>Email Verification</h2>
            <p>Your verification OTP is:</p>
            <h1 style="letter-spacing: 8px;">${otp}</h1>
            <p>This OTP expires in ${OTP_EXPIRY_MINUTES} minutes.</p>
            <p>If you did not request this, ignore this email.</p>
        </div>
    `;

    return sendEmail(
        email,
        "Your Email Verification OTP",
        html
    );
};

// REGISTER: Create pending registration and send OTP
const register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "All fields are required"
            });
        }

        if (typeof password !== "string" || password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }

        const existingUser = await User.findOne({
            email: normalizedEmail
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        const existingPending = await PendingRegistration.findOne({
            email: normalizedEmail
        });

        const now = new Date();

        if (
            existingPending &&
            (now - existingPending.lastOtpSentAt) <
            OTP_RESEND_SECONDS * 1000
        ) {
            return res.status(429).json({
                success: false,
                message: "Please wait before requesting another OTP"
            });
        }

        const otp = generateOTP();

        const hashedPassword = await bcrypt.hash(password, 12);

        const otpHash = hashOTP(otp);

        const pendingData = {
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            otpHash,
            otpExpiresAt: new Date(
                now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000
            ),
            otpAttempts: 0,
            lastOtpSentAt: now,
            expiresAt: new Date(
                now.getTime() + 30 * 60 * 1000
            )
        };

        if (existingPending) {
            await PendingRegistration.updateOne(
                { _id: existingPending._id },
                { $set: pendingData }
            );
        } else {
            await PendingRegistration.create(pendingData);
        }

        try {
            await sendOTPEmail(normalizedEmail, otp);
        } catch (emailError) {
            await PendingRegistration.deleteOne({
                email: normalizedEmail
            });

            throw emailError;
        }

        return res.status(200).json({
            success: true,
            message: "OTP sent successfully to your email"
        });

    } catch (error) {
        console.error("Register Error:", error);

        return res.status(500).json({
            success: false,
            message: "Registration failed. Please try again."
        });
    }
};

// VERIFY OTP: Create actual user after successful verification
const verifyOTP = async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({
                success: false,
                message: "Email and OTP are required"
            });
        }

        if (!/^\d{6}$/.test(String(otp))) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 6-digit OTP"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const pending = await PendingRegistration.findOne({
            email: normalizedEmail
        });

        if (!pending) {
            return res.status(404).json({
                success: false,
                message: "Registration not found. Please register again."
            });
        }

        if (pending.expiresAt <= new Date()) {
            await PendingRegistration.deleteOne({
                _id: pending._id
            });

            return res.status(400).json({
                success: false,
                message: "Registration expired. Please register again."
            });
        }

        if (pending.otpExpiresAt <= new Date()) {
            return res.status(400).json({
                success: false,
                message: "OTP expired. Please request a new OTP."
            });
        }

        if (pending.otpAttempts >= MAX_OTP_ATTEMPTS) {
            return res.status(429).json({
                success: false,
                message: "Maximum OTP attempts reached. Please request a new OTP."
            });
        }

        const submittedHash = hashOTP(String(otp));

        if (submittedHash !== pending.otpHash) {
            pending.otpAttempts += 1;
            await pending.save();

            return res.status(400).json({
                success: false,
                message: "Incorrect OTP"
            });
        }

        const existingUser = await User.findOne({
            email: normalizedEmail
        });

        if (existingUser) {
            await PendingRegistration.deleteOne({
                _id: pending._id
            });

            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        await User.create({
            name: pending.name,
            email: pending.email,
            password: pending.password
        });

        await PendingRegistration.deleteOne({
            _id: pending._id
        });

        return res.status(200).json({
            success: true,
            message: "Email verified and account created successfully. Please login."
        });

    } catch (error) {
        console.error("Verify OTP Error:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        return res.status(500).json({
            success: false,
            message: "OTP verification failed"
        });
    }
};

// RESEND OTP
const resendOTP = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Email is required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const pending = await PendingRegistration.findOne({
            email: normalizedEmail
        });

        if (!pending) {
            return res.status(404).json({
                success: false,
                message: "Registration not found. Please register again."
            });
        }

        if (pending.expiresAt <= new Date()) {
            await PendingRegistration.deleteOne({
                _id: pending._id
            });

            return res.status(400).json({
                success: false,
                message: "Registration expired. Please register again."
            });
        }

        const now = new Date();

        const secondsSinceLastSend =
            (now - pending.lastOtpSentAt) / 1000;

        if (secondsSinceLastSend < OTP_RESEND_SECONDS) {
            return res.status(429).json({
                success: false,
                message: `Please wait ${Math.ceil(
                    OTP_RESEND_SECONDS - secondsSinceLastSend
                )} seconds before requesting another OTP`
            });
        }

        const otp = generateOTP();

        pending.otpHash = hashOTP(otp);
        pending.otpExpiresAt = new Date(
            now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000
        );
        pending.otpAttempts = 0;
        pending.lastOtpSentAt = now;

        await pending.save();

        try {
            await sendOTPEmail(normalizedEmail, otp);
        } catch (emailError) {
            // Invalidate an OTP that could not be delivered.
            pending.otpExpiresAt = new Date(0);
            await pending.save();

            throw emailError;
        }

        return res.status(200).json({
            success: true,
            message: "A new OTP has been sent to your email"
        });

    } catch (error) {
        console.error("Resend OTP Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to resend OTP. Please try again."
        });
    }
};

// LOGIN USER
const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({
            email: normalizedEmail
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const token = generateToken(user._id);

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: {
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email
                }
            }
        });

    } catch (error) {
        console.error("Login Error:", error);

        return res.status(500).json({
            success: false,
            message: "Login failed"
        });
    }
};

module.exports = {
    register,
    verifyOTP,
    resendOTP,
    login
};
