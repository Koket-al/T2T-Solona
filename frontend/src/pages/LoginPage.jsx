import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Mail, Lock, Loader, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import Input from "../components/Input";
import { useAuthStore } from "../store/authStore";
import "../pages/LoginPage.css";

const LoginPage = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const { login, isLoading, error, needsVerification, clearError, warmupServer } = useAuthStore();

  useEffect(() => {
    clearError();
    warmupServer();
  }, [clearError, warmupServer]);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      await login(email, password);
    } catch {
      // Handled via authStore error state
    }
  };

  return (
    <div className="login-gate-wrapper">
      {/* Background Decorative Elements */}
      <div className="cyber-ring"></div>
      
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="login-glass-card"
      >
        <div className="login-header">
          <div className="brand-section">
            <h1 className="brand-logo-text">T2T</h1>
            <p className="brand-subtext">TECHNOLOGIES</p>
          </div>
          <h2 className="gate-title">Welcome back</h2>
          <p className="brand-subtext" style={{ marginBottom: 0 }}>Sign in to your T2T wallet</p>
        </div>

        <form onSubmit={handleLogin} className="login-form-cyber">
          <div className="input-group">
            <Input
              icon={Mail}
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="input-group">
            <Input
              icon={Lock}
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <div className="forgot-password-box">
            <Link to="/forgot-password">
              Forgot password?
            </Link>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              className="cyber-error-box"
            >
              <ShieldCheck size={16} />{" "}
              <span>
                {error}
                {needsVerification && (
                  <>
                    {" "}
                    <Link to="/verify-email" style={{ textDecoration: "underline", fontWeight: 700, color: "inherit" }}>
                      Verify email now →
                    </Link>
                  </>
                )}
              </span>
            </motion.div>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="gate-submit-btn"
            type="submit"
            disabled={isLoading}
          >
            {isLoading ? <Loader className="spinner" /> : "Sign in"}
          </motion.button>
        </form>

        <div className="login-gate-footer">
          <p>
            New to T2T?{" "}
            <Link to="/signup" className="signup-highlight">
                Create an account
            </Link>
          </p>
        </div>
      </motion.div>

      <div className="bottom-compliance">
        T2T TECHNOLOGIES · POWERED BY SOLANA DEVNET
      </div>
    </div>
  );
};

export default LoginPage;