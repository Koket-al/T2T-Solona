import express from "express";
import {
  login,
  logout,
  signup,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  checkAuth,
} from "../controllers/auth.controller.js";
import { verifyToken } from "../middleware/verifyToken.js";
import {
  authRecoveryLimiter,
  loginLimiter,
  signupLimiter,
} from "../middleware/rateLimiters.js";

const router = express.Router();

router.get("/check-auth", verifyToken, checkAuth);

router.post("/signup", signupLimiter, signup);
router.post("/login", loginLimiter, login);
router.post("/logout", logout);

router.post("/verify-email", authRecoveryLimiter, verifyEmail);
router.post("/resend-verification", authRecoveryLimiter, resendVerification);
router.post("/forgot-password", authRecoveryLimiter, forgotPassword);
router.post("/reset-password/:token", authRecoveryLimiter, resetPassword);

export default router;
