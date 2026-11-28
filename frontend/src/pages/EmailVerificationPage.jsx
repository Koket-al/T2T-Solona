import { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuthStore } from "../store/authStore";
import toast from "react-hot-toast";
import "../pages/EmailVerificationPage.css";

const EmailVerificationPage = () => {
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [resendEmailInput, setResendEmailInput] = useState("");
  const inputRefs = useRef([]);
  const navigate = useNavigate();

  const { error, isLoading, verifyEmail, resendVerification, clearError, user, pendingEmail } = useAuthStore();

  const handleChange = (index, value) => {
    if (error) clearError();
    if (!/^\d*$/.test(value)) return;

    const newCode = [...code];

    if (value.length > 1) {
      const pasted = value.slice(0, 6).split("");
      for (let i = 0; i < 6; i++) newCode[i] = pasted[i] || "";
    } else {
      newCode[index] = value;
    }

    setCode(newCode);

    const nextIndex = newCode.findIndex((d) => d === "");
    if (nextIndex !== -1) inputRefs.current[nextIndex]?.focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    const verificationCode = code.join("");
    if (verificationCode.length !== 6) {
      toast.error("Please enter a 6-digit code");
      return;
    }
    try {
      await verifyEmail(verificationCode);
      toast.success("Email verified successfully!");
      navigate("/");
    } catch (err) {
      console.log("Verification Error caught in UI:", err.message);
    }
  };

  useEffect(() => {
    if (user && code.every((digit) => digit !== "")) {
      handleSubmit();
    }
  }, [code, user]);

  return (
    <div className="verification-container">
      <motion.div
        initial={{ opacity: 0, y: -50 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="verification-card"
      >
        <h2 className="verification-title">Verify Your Email</h2>
        <p className="verification-subtitle">
          Enter the 6-digit code sent to your email.
        </p>
        <p style={{ fontSize: "0.82rem", color: "#b45309", background: "#fef3c7", padding: "8px 12px", borderRadius: "8px", marginBottom: "14px", fontWeight: 600 }}>
          Not in your inbox? Please check your Spam or Junk folder.
        </p>

        {error && <p className="error-message">{error}</p>}

        <form onSubmit={handleSubmit} className="verification-form">
          <div className="code-inputs">
            {code.map((digit, index) => (
              <input
                key={index}
                ref={(el) => (inputRefs.current[index] = el)}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength="1"
                value={digit}
                onChange={(e) => handleChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onFocus={() => clearError()}
                disabled={isLoading}
                className={`code-input ${error ? "input-error" : ""}`}
                autoFocus={index === 0}
              />
            ))}
          </div>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="verify-button"
            disabled={isLoading || code.some((d) => !d)}
            type="submit"
          >
            {isLoading ? "Verifying..." : "Verify Email"}
          </motion.button>

          {!user?.email && !pendingEmail && (
            <input
              type="email"
              placeholder="Your email (for resending code)"
              value={resendEmailInput}
              onChange={(e) => setResendEmailInput(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 12px",
                marginBottom: "12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "0.88rem",
                boxSizing: "border-box",
              }}
            />
          )}

          <p className="resend-text">
            Didn't receive a code?{" "}
            <button
              type="button"
              className="resend-link"
              disabled={isLoading}
              onClick={async () => {
                const targetEmail = user?.email || pendingEmail || resendEmailInput.trim();
                if (!targetEmail) {
                  toast.error("Enter your email address first to resend the code.");
                  return;
                }
                try {
                  const res = await resendVerification(targetEmail);
                  toast.success(res.message || "New verification code sent.");
                } catch (err) {
                  toast.error(err.message || "Could not resend verification code.");
                }
              }}
            >
              Resend Code
            </button>
          </p>
        </form>
      </motion.div>
    </div>
  );
};

export default EmailVerificationPage;