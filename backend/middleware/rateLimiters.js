import rateLimit from "express-rate-limit";

function createJsonLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
  });
}

export const globalLimiter = createJsonLimiter({
  windowMs: 60 * 1000,
  max: 150,
  message: "Too many requests. Please wait a moment and try again.",
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { success: false, message: "Too many login attempts. Please wait 15 minutes and try again." },
});

export const signupLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many signup attempts. Please wait 15 minutes and try again.",
});

export const authRecoveryLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many verification or password reset attempts. Please try again later.",
});

export const scanLimiter = createJsonLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: "Too many bottle code requests. Please slow down.",
});

