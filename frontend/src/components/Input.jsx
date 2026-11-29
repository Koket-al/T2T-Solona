import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import '../components/Input.css';

const Input = ({ icon: Icon, type, ...props }) => {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const effectiveType = isPassword && showPassword ? 'text' : type;

  return (
    <div className='input-container'>
      <div className='input-icon'>
        <Icon className='input-icon-svg' />
      </div>
      <input
        {...props}
        type={effectiveType}
        className={`input-field ${isPassword ? 'input-field-password' : ''}`}
      />
      {isPassword && (
        <button
          type='button'
          className='input-toggle-btn'
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          title={showPassword ? 'Hide password' : 'Show password'}
        >
          {showPassword ? <EyeOff className='input-toggle-svg' /> : <Eye className='input-toggle-svg' />}
        </button>
      )}
    </div>
  );
};

export default Input;
