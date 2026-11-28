import { motion } from "framer-motion";
import Input from "../components/Input";
import { Loader, Lock, Mail, User, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import PasswordStrengthMeter from "../components/PasswordStrengthMeter";
import { useAuthStore } from "../store/authStore";
import "../pages/SignUpPage.css";

const SignUpPage = () => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  const { signup, error, isLoading, clearError, warmupServer } = useAuthStore();

  useEffect(() => {
    clearError();
    warmupServer();
  }, [clearError, warmupServer]);

  const handleSignUp = async (e) => {
    e.preventDefault();

    try {
      await signup(email, password, name);
      navigate("/verify-email");
    } catch {
      // Handled via authStore error state
    }
  };

  return (
    <div className="login-gate-wrapper">
      {/* Background Decorative Element */}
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
          <h2 className="gate-title">Create your account</h2>
          <p className="brand-subtext" style={{ marginBottom: 0 }}>Start earning from every bottle</p>
        </div>

        <form onSubmit={handleSignUp} className="login-form-cyber">
          <div className="input-group">
            <Input
              icon={User}
              type="text"
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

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
              placeholder="Create a password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              className="cyber-error-box"
            >
              <ShieldCheck size={16} /> {error}
            </motion.div>
          )}

          <div className="strength-meter-container">
            <PasswordStrengthMeter password={password} />
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="gate-submit-btn"
            type="submit"
            disabled={isLoading}
          >
            {isLoading ? <Loader className="spinner" /> : "Create account"}
          </motion.button>
        </form>

        <div className="login-gate-footer">
          <p>
            Already have an account?{" "}
            <Link to="/login" className="signup-highlight">
              Sign in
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

export default SignUpPage;