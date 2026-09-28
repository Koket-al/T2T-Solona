import { useRef, useState } from "react";
import { ImageIcon, Loader2, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { compressImage } from "../utils/imageUpload";

/**
 * Reusable image picker for admin forms.
 * Picks a file, compresses it in the browser, previews it instantly,
 * and hands the data URI to the parent form via onImageChange.
 * Replaces the old "paste an image URL" inputs.
 */
const ImagePicker = ({ value, onChange, label = "PRODUCT IMAGE" }) => {
  const inputRef = useRef(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;

    setIsProcessing(true);
    try {
      const dataUri = await compressImage(file);
      onChange(dataUri);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemove = () => onChange("");

  return (
    <div>
      <label style={{ display: 'block', fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: '6px', letterSpacing: '1px' }}>
        <ImageIcon size={11} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> {label}
      </label>

      <div
        onClick={() => !isProcessing && inputRef.current?.click()}
        style={{
          border: '2px dashed var(--border-strong)',
          borderRadius: '14px',
          padding: value ? '10px' : '24px',
          textAlign: 'center',
          cursor: isProcessing ? 'wait' : 'pointer',
          background: 'var(--glass-strong)',
          transition: 'border-color 0.2s',
        }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--green-500)'; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-strong)'; }}
      >
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleFile} style={{ display: 'none' }} />

        {isProcessing ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '18px', color: 'var(--text-secondary)', fontSize: '0.85rem', fontWeight: 700 }}>
            <Loader2 size={18} className="animate-spin" /> Processing image...
          </div>
        ) : value ? (
          <div style={{ position: 'relative' }}>
            <img src={value} alt="Preview" style={{ width: '100%', maxHeight: '180px', objectFit: 'cover', borderRadius: '10px', display: 'block' }} />
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handleRemove(); }}
              title="Remove image"
              style={{
                position: 'absolute', top: '8px', right: '8px',
                background: 'rgba(15, 23, 42, 0.75)', color: '#fff',
                border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer',
                display: 'flex', alignItems: 'center',
              }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ) : (
          <div style={{ padding: '10px', color: 'var(--text-muted)' }}>
            <ImageIcon size={26} style={{ margin: '0 auto 8px', display: 'block', color: 'var(--green-600)' }} />
            <p style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', margin: 0 }}>Click to upload an image</p>
            <p style={{ fontSize: '0.68rem', marginTop: '4px' }}>PNG, JPG or WebP — auto-compressed for you</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImagePicker;
