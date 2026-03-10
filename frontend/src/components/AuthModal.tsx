import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { login, register, fetchCurrentUser } from '../services/authService';
import useStore from '../store/useStore';

const AuthModal: React.FC = () => {
  const navigate = useNavigate();
  const { authModalOpen, setAuthModalOpen, isRegisterMode, setIsRegisterMode, setUser } = useStore();
  
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captcha, setCaptcha] = useState('');
  const [inputCaptcha, setInputCaptcha] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Generate random captcha
  const generateCaptcha = () => {
    const chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let result = '';
    for (let i = 0; i < 4; i++) {
      result += chars[Math.floor(Math.random() * chars.length)];
    }
    setCaptcha(result);
  };

  useEffect(() => {
    if (authModalOpen) {
      generateCaptcha();
      setError('');
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setInputCaptcha('');
    }
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Username validation: English letters only
    const usernameRegex = /^[A-Za-z]+$/;
    if (!usernameRegex.test(username)) {
      setError('用户名必须是英文字母');
      return;
    }

    if (isRegisterMode && password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    // Captcha validation
    if (inputCaptcha.toLowerCase() !== captcha.toLowerCase()) {
      setError('验证码错误');
      generateCaptcha();
      setInputCaptcha('');
      return;
    }

    setLoading(true);

    try {
      if (isRegisterMode) {
        await register(username, password);
        // After successful registration, auto login
        const data = await login(username, password);
        sessionStorage.setItem('token', data.access_token);
        sessionStorage.setItem('refresh_token', data.refresh_token);
        const currentUser = await fetchCurrentUser();
        setUser(currentUser);
        setAuthModalOpen(false);
      } else {
        const data = await login(username, password);
        sessionStorage.setItem('token', data.access_token);
        sessionStorage.setItem('refresh_token', data.refresh_token);
        const currentUser = await fetchCurrentUser();
        setUser(currentUser);
        setAuthModalOpen(false);
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || (isRegisterMode ? '注册失败，请稍后重试' : '登录失败，请检查用户名和密码');
      setError(msg);
      console.error(err);
      generateCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]">
      <div 
        className="fixed inset-0" 
        onClick={() => setAuthModalOpen(false)}
      ></div>
      
      {/* 主卡片 */}
      <div className="glass-card w-full max-w-[500px] rounded-2xl p-8 relative z-10 animate-[scaleIn_0.3s_ease-out] border border-white/10 shadow-2xl">
        <button 
          onClick={() => setAuthModalOpen(false)}
          className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
          </svg>
        </button>

        {/* Logo区域 */}
        <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-white mb-2">
              {isRegisterMode ? '创建账号' : '欢迎回来'}
            </h1>
            <p className="text-sm text-slate-400">
              {isRegisterMode ? '开始您的创作之旅' : '登录以继续您的创作'}
            </p>
        </div>

        {/* 错误提示 */}
        {error && (
            <div className="mb-6 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-start gap-2 shake">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 flex-shrink-0 mt-0.5">
                <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zm-1.72 6.97a.75.75 0 10-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 101.06 1.06L12 13.06l1.72 1.72a.75.75 0 101.06-1.06L13.06 12l1.72-1.72a.75.75 0 10-1.06-1.06L12 10.94l-1.72-1.72z" clipRule="evenodd" />
              </svg>
              <span>{error}</span>
            </div>
        )}

        {/* 表单 */}
        <form onSubmit={handleSubmit} className="space-y-5">
            {/* 用户名 */}
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-400 ml-1">用户名</label>
                <div className="input-wrapper relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
                        </svg>
                    </div>
                    <input 
                        type="text" 
                        id="username"
                        className="input-field w-full rounded-lg pl-10 pr-4 py-3 text-sm placeholder-slate-600" 
                        placeholder="请输入用户名（仅限英文字母）"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                    />
                </div>
            </div>

            {/* 密码 */}
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-400 ml-1">密码</label>
                <div className="input-wrapper relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                        </svg>
                    </div>
                    <input 
                        type={showPassword ? "text" : "password"}
                        id="password"
                        className="input-field w-full rounded-lg pl-10 pr-10 py-3 text-sm placeholder-slate-600" 
                        placeholder="请输入密码"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                    <button 
                        type="button" 
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                    >
                        {showPassword ? (
                           <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                           </svg>
                        ) : (
                           <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"></path>
                           </svg>
                        )}
                    </button>
                </div>
            </div>

            {/* 确认密码 (注册时) */}
            {isRegisterMode && (
                <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-400 ml-1">确认密码</label>
                    <div className="input-wrapper relative">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
                            </svg>
                        </div>
                        <input 
                            type="password" 
                            className="input-field w-full rounded-lg pl-10 pr-4 py-3 text-sm placeholder-slate-600" 
                            placeholder="请再次输入密码"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required={isRegisterMode}
                        />
                    </div>
                </div>
            )}

            {/* 验证码 */}
            <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-400 ml-1">验证码</label>
                <div className="flex space-x-3">
                    <div className="input-wrapper relative flex-1">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
                            </svg>
                        </div>
                        <input 
                            type="text" 
                            id="captcha"
                            className="input-field w-full rounded-lg pl-10 pr-4 py-3 text-sm placeholder-slate-600" 
                            placeholder="请输入验证码"
                            value={inputCaptcha}
                            onChange={(e) => setInputCaptcha(e.target.value)}
                            required
                        />
                    </div>
                    <div 
                        onClick={generateCaptcha}
                        className="w-32 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-lg font-bold text-blue-300 select-none cursor-pointer hover:bg-white/10 transition-colors"
                        title="点击刷新验证码"
                    >
                        {captcha}
                    </div>
                </div>
            </div>

            {/* 按钮 */}
            <button 
                type="submit" 
                disabled={loading}
                className="btn-primary w-full rounded-lg py-3 text-white font-medium text-sm flex items-center justify-center space-x-2 mt-6 disabled:opacity-70 disabled:cursor-not-allowed shadow-lg shadow-blue-500/20"
            >
                {loading ? (
                    <>
                       <div className="spinner inline-block mr-2 border-2 border-white/30 border-t-white rounded-full w-4 h-4 animate-spin"></div>
                       <span>{isRegisterMode ? '正在注册...' : '正在登录...'}</span>
                    </>
                ) : (
                    <span>{isRegisterMode ? '立即注册' : '登录'}</span>
                )}
            </button>

            {/* 切换登录/注册 */}
            <div className="text-center pt-2">
                <p className="text-sm text-slate-500">
                    {isRegisterMode ? '已有账号？' : '还没有账号？'}
                    <button 
                        type="button"
                        onClick={() => {
                            setIsRegisterMode(!isRegisterMode);
                            setError('');
                            setUsername('');
                            setPassword('');
                            setConfirmPassword('');
                            setInputCaptcha('');
                            generateCaptcha();
                        }}
                        className="text-blue-400 hover:text-blue-300 font-medium transition-colors hover:underline ml-1"
                    >
                        {isRegisterMode ? '去登录' : '去注册'}
                    </button>
                </p>
            </div>
        </form>
      </div>
    </div>
  );
};

export default AuthModal;
