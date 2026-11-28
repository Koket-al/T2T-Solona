import { useState, useRef, useEffect } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, Upload, Keyboard } from "lucide-react";
import toast from "react-hot-toast";

const READER_ELEMENT_ID = "t2t-qr-scanner-region";

const QrScannerPanel = ({ onSubmitCode, isSubmitting = false }) => {
  const [manualCode, setManualCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const scannerRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const scanner = new Html5Qrcode(READER_ELEMENT_ID);
      scannerRef.current = scanner;
      setCameraActive(true);
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          const cleaned = decodedText.trim().toUpperCase();
          setManualCode(cleaned);
          await stopCamera();
          toast.success(`QR scanned: ${cleaned}`);
          onSubmitCode(cleaned);
        },
        () => {}
      );
    } catch (err) {
      setCameraActive(false);
      scannerRef.current = null;
      const msg =
        err?.name === "NotAllowedError"
          ? "Camera access denied. Use Upload QR Image or manual code input below."
          : "Camera unavailable in this environment. Use Upload QR Image or manual code input below.";
      setCameraError(msg);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);

    try {
      const scanner = new Html5Qrcode("t2t-qr-file-probe");
      const decodedText = await scanner.scanFile(file, false);
      await scanner.clear();
      const cleaned = decodedText.trim().toUpperCase();
      setManualCode(cleaned);
      toast.success(`QR decoded from image: ${cleaned}`);
      onSubmitCode(cleaned);
    } catch {
      toast.error("Could not decode a QR code from that image.");
    } finally {
      e.target.value = "";
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const cleaned = manualCode.trim().toUpperCase();
    if (!cleaned) return;
    onSubmitCode(cleaned);
  };

  return (
    <div>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
        {!cameraActive ? (
          <button
            type="button"
            onClick={startCamera}
            disabled={isSubmitting}
            className="table-action-btn"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", borderColor: "var(--green-100)", background: "var(--green-50)", color: "var(--green-700)" }}
          >
            <Camera size={14} /> Scan QR with Camera
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            className="table-action-btn"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", borderColor: "#fecaca", background: "var(--red-50)", color: "#b91c1c" }}
          >
            <CameraOff size={14} /> Stop Camera
          </button>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isSubmitting}
          className="table-action-btn"
          style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <Upload size={14} /> Upload QR Image
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileUpload}
          style={{ display: "none" }}
        />
      </div>

      {/* Camera viewfinder */}
      <div
        id={READER_ELEMENT_ID}
        style={{
          display: cameraActive ? "block" : "none",
          width: "100%",
          maxWidth: "320px",
          margin: "0 auto 14px",
          borderRadius: "14px",
          overflow: "hidden",
          border: "1px solid var(--green-100)",
        }}
      />
      <div id="t2t-qr-file-probe" style={{ display: "none" }} />

      {cameraError && (
        <p style={{ fontSize: "0.78rem", color: "#b45309", background: "#fef3c7", padding: "8px 12px", borderRadius: "10px", marginBottom: "12px" }}>
          {cameraError}
        </p>
      )}

      {/* Manual QR code input fallback */}
      <form onSubmit={handleManualSubmit} className="redeem-form">
        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.72rem", fontWeight: 700, color: "var(--text-muted)", marginBottom: "6px" }}>
          <Keyboard size={13} /> ENTER OR PASTE BOTTLE QR CODE
        </div>
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value.toUpperCase())}
          maxLength={16}
          placeholder="e.g. CAP4X9A2"
          disabled={isSubmitting}
        />
        <button type="submit" disabled={isSubmitting || !manualCode.trim()}>
          {isSubmitting ? "VERIFYING & CLAIMING..." : "REDEEM QR REWARD"}
        </button>
      </form>
    </div>
  );
};

export default QrScannerPanel;

