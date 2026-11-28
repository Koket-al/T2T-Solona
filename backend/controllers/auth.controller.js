import bcryptjs from "bcryptjs";
import crypto from "crypto";
import {
  generateTokenAndSetCookie,
  getAuthCookieOptions,
} from "../utils/generateTokenAndSetCookie.js";
import {
  sendPasswordResetEmail,
  sendResetSuccessEmail,
  sendVerificationEmail,
  sendWelcomeEmail,
} from "../mailtrap/emails.js";
import { User } from "../models/user.model.js";
import { generateSecureCode, hashToken } from "../utils/security.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isValidEmail = (email) =>
  typeof email === "string" &&
  email.trim().length <= 254 &&
  EMAIL_PATTERN.test(email.trim());

const isValidPassword = (password) =>
  typeof password === "string" && password.length >= 6 && password.length <= 128;

const isValidName = (name) =>
  typeof name === "string" && name.trim().length > 0 && name.trim().length <= 100;

function sanitizeUser(user) {
  const obj = user?.toObject ? user.toObject() : { ...user };
  delete obj.password;
  delete obj.verificationToken;
  delete obj.verificationTokenExpiresAt;
  delete obj.resetPasswordToken;
  delete obj.resetPasswordExpiresAt;
  return obj;
}

export const signup = async (req, res) => {
  const { email, password, name } = req.body;

  try {
    if (!isValidEmail(email) || !isValidPassword(password) || !isValidName(name)) {
      return res.status(400).json({ success: false, message: "Invalid input" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser && existingUser.isVerified) {
      return res
        .status(400)
        .json({ success: false, message: "User already exists" });
    }

    const hashedPassword = await bcryptjs.hash(password, 10);
    const verificationToken = generateSecureCode(6);
    const expiresAt = Date.now() + 15 * 60 * 1000;
    let user = existingUser;
    const isNewUser = !existingUser;

    if (existingUser) {
      existingUser.name = cleanName;
      existingUser.password = hashedPassword;
      existingUser.verificationToken = verificationToken;
      existingUser.verificationTokenExpiresAt = expiresAt;
      await existingUser.save();
    } else {
      user = new User({
        email: cleanEmail,
        password: hashedPassword,
        name: cleanName,
        verificationToken,
        verificationTokenExpiresAt: expiresAt,
        isVerified: false,
      });
      await user.save();
    }

    try {
      await sendVerificationEmail(user.email, verificationToken);
    } catch (mailErr) {
      if (isNewUser) {
        await User.deleteOne({ _id: user._id }).catch(() => {});
      }
      console.error("Signup email error:", mailErr?.message || mailErr);
      return res.status(500).json({
        success: false,
        message: "Could not send verification email. Check the email address or try again in a moment.",
      });
    }

    res.status(201).json({
      success: true,
      message: "User created successfully. Please check your email for the verification code.",
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error("Signup error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;

  if (!isValidEmail(email) || !isValidPassword(password)) {
    return res.status(400).json({ success: false, message: "Invalid input" });
  }

  try {
    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid credentials" });
    }

    const isPasswordValid = await bcryptjs.compare(password, user.password);
    if (!isPasswordValid) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid credentials" });
    }

    if (!user.isVerified) {
      return res.status(400).json({
        success: false,
        needsVerification: true,
        email: user.email,
        message: "Please verify your email before logging in",
      });
    }

    const token = generateTokenAndSetCookie(res, user._id);

    user.lastLogin = new Date();
    await user.save();

    res.status(200).json({
      success: true,
      message: "Logged in successfully",
      user: sanitizeUser(user),
      token,
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const resendVerification = async (req, res) => {
  const { email } = req.body;

  if (!isValidEmail(email)) {
    return res.status(400).json({ success: false, message: "Please provide a valid email address." });
  }

  try {
    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(200).json({
        success: true,
        message: "If an unverified account exists for that email, a new verification code has been sent.",
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "This email is already verified. You can sign in directly.",
      });
    }

    const verificationToken = generateSecureCode(6);
    user.verificationToken = verificationToken;
    user.verificationTokenExpiresAt = Date.now() + 15 * 60 * 1000;
    await user.save();

    await sendVerificationEmail(user.email, verificationToken);

    res.status(200).json({
      success: true,
      message: "A new 6-digit verification code has been sent to your email.",
    });
  } catch (error) {
    console.error("resendVerification error:", error);
    res.status(500).json({
      success: false,
      message: "Could not send verification email right now. Please try again shortly.",
    });
  }
};

export const logout = async (_req, res) => {
  const { maxAge: _maxAge, ...clearOpts } = getAuthCookieOptions();
  res.clearCookie("token", clearOpts);
  res.status(200).json({ success: true, message: "Logged out successfully" });
};

export const verifyEmail = async (req, res) => {
  const { code } = req.body;

  try {
    if (typeof code !== "string" || !/^\d{6}$/.test(code.trim())) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid code format" });
    }

    const cleanCode = code.trim();
    const user = await User.findOne({
      verificationToken: cleanCode,
      verificationTokenExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired verification code",
      });
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    user.verificationTokenExpiresAt = undefined;
    await user.save();

    const token = generateTokenAndSetCookie(res, user._id);
    sendWelcomeEmail(user.email, user.name).catch((mailErr) => {
      console.error("Welcome email warning:", mailErr?.message || mailErr);
    });

    res.status(200).json({
      success: true,
      message: "Email verified successfully",
      user: sanitizeUser(user),
      token,
    });
  } catch (error) {
    console.error("verifyEmail error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const forgotPassword = async (req, res) => {
  const { email } = req.body;

  if (!isValidEmail(email)) {
    return res.status(400).json({ success: false, message: "Invalid input" });
  }

  try {
    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (user) {
      const resetToken = crypto.randomBytes(20).toString("hex");
      user.resetPasswordToken = hashToken(resetToken);
      user.resetPasswordExpiresAt = Date.now() + 60 * 60 * 1000;
      await user.save();

      await sendPasswordResetEmail(
        user.email,
        `${process.env.CLIENT_URL || process.env.FRONTEND_URL}/reset-password/${resetToken}`
      );
    }

    res.status(200).json({
      success: true,
      message: "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (error) {
    console.error("forgotPassword error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const resetPassword = async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;

  if (typeof token !== "string" || !/^[a-f0-9]{40}$/i.test(token.trim())) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid or expired reset token" });
  }

  if (!isValidPassword(password)) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid password" });
  }

  const hashedToken = hashToken(token.trim());

  try {
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpiresAt: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }

    user.password = await bcryptjs.hash(password, 10);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpiresAt = undefined;
    await user.save();

    sendResetSuccessEmail(user.email).catch((mailErr) => {
      console.error("Reset confirmation email warning:", mailErr?.message || mailErr);
    });

    res.status(200).json({
      success: true,
      message: "Password reset successful",
    });
  } catch (error) {
    console.error("resetPassword error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const checkAuth = async (req, res) => {
  try {
    if (!req.userId) {
      return res
        .status(401)
        .json({ success: false, message: "Not authenticated" });
    }

    const user = await User.findById(req.userId).select("-password");
    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: "User not found" });
    }

    res.status(200).json({ success: true, user: sanitizeUser(user) });
  } catch (error) {
    console.error("checkAuth error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};
