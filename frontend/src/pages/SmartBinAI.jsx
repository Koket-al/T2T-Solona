import { motion } from "framer-motion";
import { useState, useRef, useEffect } from "react";
import * as tf from "@tensorflow/tfjs";
import * as cocoSsd from "@tensorflow-models/coco-ssd";
import { useAuthStore, api } from "../store/authStore";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { ShieldCheck, Trash2, UserCheck, Loader2, Recycle } from "lucide-react";
import AppSidebar from "../components/AppSidebar";
import '../pages/DashboardPage.css';

// COCO-SSD: free pretrained object detection (runs 100% in the browser, no API key, no cost).
// It knows the "bottle" class out of the box, so any plastic bottle is recognized - not just one brand.
const DETECT_INTERVAL_MS = 700;
const CONFIDENCE_THRESHOLD = 0.6;

const SmartBinAI = () => {
  const { user, logout } = useAuthStore();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const modelRef = useRef(null);
  const isDetectingRef = useRef(false);

  // Logic Steps: 1 (AI Scan), 2 (Body Hash), 3 (T2T-ID), 4 (Success)
  const [step, setStep] = useState(1);
  const [prediction, setPrediction] = useState("Initializing AI Sensors...");
  const [isAiLoading, setIsAiLoading] = useState(true);

  const [bodyCode, setBodyCode] = useState("");
  const [t2tId, setT2tId] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [rewardInfo, setRewardInfo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let stream = null;

    const loadModelAndCamera = async () => {
      try {
        await tf.ready();
        // lite_mobilenet_v2 = the fast version, ideal for real-time camera scanning
        const model = await cocoSsd.load({ base: "lite_mobilenet_v2" });
        if (cancelled) return;
        modelRef.current = model;

        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (videoRef.current) videoRef.current.srcObject = stream;
        setIsAiLoading(false);
      } catch (e) {
        if (cancelled) return;
        console.error("AI init failed:", e);
        setPrediction(e.name === "NotAllowedError" ? "Camera blocked. Allow camera access and reload." : "AI failed to load. Check your connection and reload.");
        toast.error("Camera access is needed for the AI to work");
      }
    };

    loadModelAndCamera();
    return () => {
      cancelled = true;
      if (stream) stream.getTracks().forEach(t => t.stop());
    };
  }, []);

  // AI Detection Loop
  useEffect(() => {
    if (isAiLoading || step !== 1) return;

    const clearBox = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const interval = setInterval(async () => {
      const video = videoRef.current;
      const model = modelRef.current;
      if (!video || video.readyState !== 4 || !model || isDetectingRef.current) return;

      isDetectingRef.current = true;
      try {
        const detections = await model.detect(video);
        // Only a "bottle" counts - cups, phones, hands, etc. are rejected
        const bottle = detections.find(d => d.class === "bottle" && d.score >= CONFIDENCE_THRESHOLD);

        // Draw the bounding box on the overlay canvas (same intrinsic size + objectFit as the video)
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          if (video.videoWidth) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (bottle) {
            const [x, y, w, h] = bottle.bbox;
            ctx.strokeStyle = "#34d399";
            ctx.lineWidth = 6;
            ctx.strokeRect(x, y, w, h);
            ctx.fillStyle = "rgba(52, 211, 153, 0.92)";
            ctx.fillRect(x, y - 34, 132, 30);
            ctx.fillStyle = "#065f46";
            ctx.font = "700 20px Inter, sans-serif";
            ctx.fillText("BOTTLE ✓", x + 10, y - 12);
          }
        }

        if (bottle) {
          const prob = (bottle.score * 100).toFixed(0);
          setPrediction(`BOTTLE DETECTED: ${prob}% match`);
          if (bottle.score >= CONFIDENCE_THRESHOLD + 0.2) {
            clearInterval(interval);
            clearBox();
            toast.success("Plastic bottle confirmed by AI!");
            setStep(2);
          }
        } else {
          setPrediction("CHECKING: Show a plastic bottle to the camera");
        }
      } catch (e) {
        console.error("Detection error:", e);
      } finally {
        isDetectingRef.current = false;
      }
    }, DETECT_INTERVAL_MS);

    return () => { clearInterval(interval); clearBox(); };
  }, [isAiLoading, step]);

  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    setIsProcessing(true);
    try {
      const res = await api.post("/rewards/scan", {
        hash: bodyCode.toUpperCase(),
        recyclerId: t2tId.toUpperCase(),
        isAiVerified: true,
        walletAddress: user?.walletAddress || undefined,
      });
      setRewardInfo(res.data);
      toast.success(res.data.message);
      setStep(4);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add the reward");
    } finally { setIsProcessing(false); }
  };

  // Step indicator for the scan flow
  const StepDots = ({ current }) => (
    <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginBottom: '22px' }}>
      {[1, 2, 3, 4].map(n => (
        <span key={n} style={{
          width: n === current ? '26px' : '8px',
          height: '8px',
          borderRadius: '999px',
          background: n <= current ? 'linear-gradient(90deg, var(--green-500), var(--green-600))' : 'var(--border-strong)',
          transition: 'all 0.3s ease'
        }} />
      ))}
    </div>
  );

  return (
    <div className="t2t-main-layout">
      <AppSidebar onLogout={logout} />

      <main className="t2t-content-area" style={{ display: 'flex', justifyContent: 'center' }}>
        <div style={{ maxWidth: '480px', width: '100%', textAlign: 'center', paddingTop: '12px' }}>
          <div style={{ marginBottom: '22px' }}>
            <span className="pill-soft-green"><span className="pulse-dot" /> AI SMART BIN</span>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid-card"
            style={{ padding: '34px 30px', minHeight: '480px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
          >
            <StepDots current={step} />

            {step === 1 && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <div style={{ position: 'relative', width: '100%', height: '280px', borderRadius: '18px', overflow: 'hidden', border: '1px solid var(--glass-border)', boxShadow: 'var(--shadow-md)', background: '#0f172a' }}>
                  <video ref={videoRef} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
                  {isAiLoading && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', color: '#a7f3d0', background: 'rgba(15, 23, 42, 0.6)' }}>
                      <Loader2 className="animate-spin" size={32} />
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '1.5px' }}>LOADING AI VISION</span>
                    </div>
                  )}
                </div>
                <h3 style={{ marginTop: '20px', fontWeight: 800, fontSize: '1.05rem', textTransform: 'none', letterSpacing: 0, color: 'var(--text-primary)' }}>AI Vision Scanning...</h3>
                <p style={{ color: 'var(--green-700)', fontWeight: 700, fontSize: '0.85rem' }}>{prediction}</p>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
                <div style={{
                  width: '72px', height: '72px', borderRadius: '20px', margin: '0 auto 18px',
                  background: 'linear-gradient(135deg, var(--green-50), var(--glass-strong))',
                  border: '1px solid var(--green-100)', display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <Trash2 size={32} style={{ color: 'var(--green-600)' }} />
                </div>
                <h3 style={{ fontWeight: 800, fontSize: '1.05rem', textTransform: 'none', letterSpacing: 0, color: 'var(--text-primary)' }}>Enter the Body Code</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '20px', lineHeight: 1.6 }}>
                  The bottle passed the AI check. Now type the 8-digit code printed on the bottle plastic.
                </p>
                <input type="text" className="manual-input" value={bodyCode} onChange={(e) => setBodyCode(e.target.value.toUpperCase())} maxLength={8} placeholder="BODY CODE" />
                <button onClick={() => setStep(3)} className="claim-button">NEXT</button>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
                <div style={{
                  width: '72px', height: '72px', borderRadius: '20px', margin: '0 auto 18px',
                  background: 'linear-gradient(135deg, var(--green-50), var(--glass-strong))',
                  border: '1px solid var(--green-100)', display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <UserCheck size={32} style={{ color: 'var(--green-600)' }} />
                </div>
                <h3 style={{ fontWeight: 800, fontSize: '1.05rem', textTransform: 'none', letterSpacing: 0, color: 'var(--text-primary)' }}>Enter Your T2T-ID</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '20px' }}>Which account should get the points?</p>
                <input type="text" className="manual-input" value={t2tId} onChange={(e) => setT2tId(e.target.value.toUpperCase())} placeholder="e.g. T2T-5590" />
                <button onClick={handleFinalSubmit} disabled={isProcessing} className="claim-button">
                  {isProcessing ? "PLEASE WAIT..." : "ADD MY POINTS"}
                </button>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', damping: 14 }}>
                <div style={{
                  width: '96px', height: '96px', borderRadius: '28px', margin: '0 auto 20px',
                  background: 'linear-gradient(135deg, var(--green-500), var(--green-600))',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--glow-green)'
                }}>
                  <ShieldCheck size={48} style={{ color: 'white' }} />
                </div>
                <h2 style={{ color: 'var(--green-700)', fontWeight: 900, letterSpacing: '-1px', fontSize: '1.7rem' }}>Success!</h2>
                <p style={{ color: 'var(--text-secondary)', lineHeight: 1.65, marginTop: '10px' }}>
                  {rewardInfo?.mode === "solana"
                    ? `Confirmed on Solana! +${rewardInfo.tokensMinted} T2T (CODA) SPL minted to your Phantom wallet.`
                    : "The bottle is confirmed. Your points have been updated. Turn them into T2T tokens in your wallet."}
                </p>
                {rewardInfo?.explorerUrl && (
                  <p style={{ marginTop: '8px' }}>
                    <a href={rewardInfo.explorerUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--green-700)', fontWeight: 700, fontSize: '0.82rem' }}>
                      Verify on Solana Explorer
                    </a>
                  </p>
                )}
                <Link to="/wallet" className="btn-primary-green" style={{ display: 'inline-flex', marginTop: '22px', textDecoration: 'none' }}>
                  <Recycle size={17} /> Go to my wallet
                </Link>
              </motion.div>
            )}
          </motion.div>
        </div>
      </main>
    </div>
  );
};
export default SmartBinAI;
