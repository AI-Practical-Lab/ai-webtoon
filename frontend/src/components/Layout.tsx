import React, { useEffect, useState } from 'react'
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom'
import { logout } from '../services/authService'
import useStore from '../store/useStore'
import AuthModal from './AuthModal'
import SettingsModal from './SettingsModal'

const Layout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setUser, setAuthModalOpen, setIsRegisterMode, settingsModalOpen, setSettingsModalOpen } = useStore();

  // Navbar scroll effect
  useEffect(() => {
    const handleScroll = () => {
      const nav = document.querySelector('nav')
      if (nav) {
        if (window.scrollY > 50) {
          nav.classList.add('shadow-lg', 'shadow-black/20')
        } else {
          nav.classList.remove('shadow-lg', 'shadow-black/20')
        }
      }
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const handleLogout = () => {
    logout();
    setUser(null);
    window.location.href = '/';
  };

  const handleOpenLogin = () => {
    setIsRegisterMode(false);
    setAuthModalOpen(true);
  };

  const handleOpenRegister = () => {
    setIsRegisterMode(true);
    setAuthModalOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col text-white relative">
      <AuthModal />
      <SettingsModal />
      {/* Background Glow */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl glow-bg"></div>
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl glow-bg" style={{ animationDelay: '2s' }}></div>
      </div>

      {/* Global Navigation */}
      <nav className="nav-glass fixed w-full z-50 top-0 transition-shadow duration-300 h-20">
        <div className="w-full max-w-[1600px] mx-auto px-6 sm:px-8 lg:px-12 h-full flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center space-x-3 cursor-pointer group">
              <img src="/logo.png" alt="Logo" className="w-9 h-9 rounded-lg object-cover transform group-hover:scale-105 transition-transform shadow-lg shadow-blue-500/20" />
              <span className="font-bold text-3xl brand-text">导影</span>
            </Link>

            <div className="w-px h-8 bg-white/10 hidden md:block"></div>
          
            <div className="hidden md:flex space-x-2">
              <Link 
                to="/" 
                className={`px-5 py-2.5 rounded-lg text-xl font-medium transition-colors ${
                  location.pathname === '/' 
                    ? 'text-blue-400 bg-blue-500/10 border border-blue-500/20' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                首页
              </Link>

              <Link
                to="/script-writing"
                onClick={(e) => {
                  if (!user) {
                    e.preventDefault()
                    setAuthModalOpen(true)
                  }
                }}
                className={`px-5 py-2.5 rounded-lg text-xl font-medium transition-colors ${
                  location.pathname.includes('script-writing')
                    ? 'text-blue-400 bg-blue-500/10 border border-blue-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                剧本库
              </Link>

              <Link
                to="/assets"
                onClick={(e) => {
                  if (!user) {
                    e.preventDefault()
                    setAuthModalOpen(true)
                  }
                }}
                className={`px-5 py-2.5 rounded-lg text-xl font-medium transition-colors ${
                  location.pathname.includes('assets')
                    ? 'text-blue-400 bg-blue-500/10 border border-blue-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                素材库
              </Link>

              <Link
                to="/cover-design"
                onClick={(e) => {
                  if (!user) {
                    e.preventDefault()
                    setAuthModalOpen(true)
                  }
                }}
                className={`px-5 py-2.5 rounded-lg text-xl font-medium transition-colors ${
                  location.pathname.includes('cover-design')
                    ? 'text-blue-400 bg-blue-500/10 border border-blue-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                封面库
              </Link>
              
              {user?.role === 'admin' && (
                <Link
                  to="/admin"
                  className={`px-5 py-2.5 rounded-lg text-xl font-medium transition-colors ${
                    location.pathname.includes('admin')
                      ? 'text-blue-400 bg-blue-500/10 border border-blue-500/20' 
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  系统管理
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-6 text-xl">
            {user ? (
              <>
                <span className="text-slate-400 hidden md:inline">欢迎 <span className="text-slate-200 font-medium">{user.username}</span></span>
                <button
                  onClick={() => setSettingsModalOpen(true)}
                  className="text-slate-400 hover:text-white transition-colors flex items-center space-x-1.5 group mx-2"
                >
                  <span>设置</span>
                  <svg className="w-5 h-5 transform group-hover:translate-y-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </button>
                <button 
                  onClick={handleLogout}
                  className="text-slate-400 hover:text-white transition-colors flex items-center space-x-1.5 group"
                >
                  <span>退出</span>
                  <svg className="w-6 h-6 transform group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-4">
                <button 
                  onClick={handleOpenLogin}
                  className="px-6 py-2 rounded-lg border border-white/20 text-slate-200 hover:text-white hover:border-white/40 hover:bg-white/5 transition-all text-base font-medium"
                >
                  登录
                </button>
                <button 
                  onClick={handleOpenRegister}
                  className="px-6 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white transition-all shadow-lg shadow-blue-600/20 text-base font-medium"
                >
                  注册
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Main Content Area - Add padding-top to account for fixed header */}
      <main className="flex-grow pt-20 min-h-screen">
        <Outlet />
      </main>

      {/* Global Footer */}
      <footer className="border-t border-white/10 bg-[#0a0a0f]/80 backdrop-blur-md mt-auto relative z-10">
        <div className="w-full max-w-[1400px] mx-auto px-6 sm:px-8 lg:px-12 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between text-sm text-slate-500">
            <p>用导影，导演成片! © 2026</p>
            <div className="flex space-x-8 mt-4 md:mt-0">
              <a href="#" className="hover:text-slate-300 transition-colors">帮助中心</a>
              <a href="#" className="hover:text-slate-300 transition-colors">隐私政策</a>
              <a href="#" className="hover:text-slate-300 transition-colors">联系我们</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default Layout
