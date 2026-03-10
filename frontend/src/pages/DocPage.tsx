import React from 'react';
import { Link } from 'react-router-dom';

const DocPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-300">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#0f172a]/80 backdrop-blur-lg border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center space-x-3 cursor-pointer group">
            <img src="/logo.png" alt="Logo" className="w-9 h-9 rounded-lg object-cover transform group-hover:scale-105 transition-transform shadow-lg shadow-blue-500/20" />
            <span className="font-bold text-3xl brand-text">
              导影
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-xs text-slate-400 self-center mt-2">
              使用文档
            </span>
          </Link>
          <Link
            to="/"
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white transition-colors border border-slate-700"
          >
            返回首页
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-4xl mx-auto px-6 pt-32 pb-20">
        <div className="prose prose-invert prose-lg max-w-none">
          <h1 className="text-4xl font-bold text-white mb-8">DaoYing 创作手册</h1>
          
          <div className="bg-gradient-to-r from-blue-900/30 to-purple-900/30 rounded-2xl p-8 border border-white/10 mb-16 shadow-2xl">
            <h2 className="text-2xl font-bold text-white mb-4">👋 欢迎来到智能创作世界</h2>
            <p className="text-lg text-slate-300 leading-relaxed mb-0">
              DaoYing 是您的 AI 视频导演。您只需要提供一个创意或一段文字，系统就能自动为您完成剧本编写、分镜绘制、视频生成和后期剪辑的全过程。
            </p>
          </div>

          {/* 快速入门 */}
          <section className="mb-20">
            <h2 className="text-3xl font-bold text-white mb-8 flex items-center">
              <span className="w-10 h-10 rounded-xl bg-blue-500 flex items-center justify-center text-lg mr-4 shadow-lg shadow-blue-500/30">🚀</span>
              三步制作您的第一个视频
            </h2>
            
            <div className="relative border-l-2 border-slate-800 ml-5 space-y-12 pb-4">
              {/* Step 1 */}
              <div className="relative pl-10">
                <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-blue-500 ring-4 ring-[#0f172a]"></div>
                <h3 className="text-xl font-bold text-white mb-3">第一步：创建项目</h3>
                <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700/50">
                  <p className="text-slate-300 mb-4">
                    点击首页左上角的 <span className="inline-block px-2 py-1 bg-blue-600 rounded text-xs text-white mx-1">进入创作工作台</span> 按钮。
                  </p>
                  <ul className="space-y-2 text-slate-400 text-base">
                    <li className="flex items-start">
                      <svg className="w-5 h-5 text-blue-500 mr-2 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
                      输入项目名称（例如："我的科幻短片"）
                    </li>
                    <li className="flex items-start">
                      <svg className="w-5 h-5 text-blue-500 mr-2 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
                      选择素材分类（可选，用于保持角色一致性）
                    </li>
                    <li className="flex items-start">
                      <svg className="w-5 h-5 text-blue-500 mr-2 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
                      点击确定，直接进入创作工作台
                    </li>
                  </ul>
                </div>
              </div>

              {/* Step 2 */}
              <div className="relative pl-10">
                <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-blue-500 ring-4 ring-[#0f172a]"></div>
                <h3 className="text-xl font-bold text-white mb-3">第二步：生成分镜</h3>
                <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700/50">
                  <p className="text-slate-300 mb-4">
                    在工作台左侧面板，告诉 AI 您想拍什么。
                  </p>
                  <div className="grid md:grid-cols-2 gap-4 mb-4">
                    <div className="bg-slate-900/50 p-4 rounded-lg">
                      <div className="text-xs text-slate-500 mb-1">输入主题</div>
                      <div className="text-slate-300">例如："一只小猫在太空探险"</div>
                    </div>
                    <div className="bg-slate-900/50 p-4 rounded-lg">
                      <div className="text-xs text-slate-500 mb-1">选择分辨率</div>
                      <div className="text-slate-300">选择 "9:16 (竖屏)" 或 "16:9 (横屏)"</div>
                    </div>
                  </div>
                  <p className="text-slate-400">
                    点击 <span className="text-blue-400 font-medium">开始生成剧本</span>，AI 会自动写出分镜脚本。您可以直接修改脚本中的文字，让故事更完美。
                  </p>
                </div>
              </div>

              {/* Step 3 */}
              <div className="relative pl-10">
                <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-blue-500 ring-4 ring-[#0f172a]"></div>
                <h3 className="text-xl font-bold text-white mb-3">第三步：生成视频</h3>
                <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700/50">
                  <ol className="space-y-4 text-slate-300">
                    <li className="flex items-center">
                      <span className="w-6 h-6 rounded-full bg-slate-700 text-xs flex items-center justify-center mr-3">1</span>
                      点击 <span className="text-white font-medium mx-2">生成分镜画面</span>，AI 将为每一幕绘制图片
                    </li>
                    <li className="flex items-center">
                      <span className="w-6 h-6 rounded-full bg-slate-700 text-xs flex items-center justify-center mr-3">2</span>
                      检查画面是否满意（不满意可点击单张重新生成）
                    </li>
                    <li className="flex items-center">
                      <span className="w-6 h-6 rounded-full bg-slate-700 text-xs flex items-center justify-center mr-3">3</span>
                      点击 <span className="text-green-400 font-medium mx-2">合成完整视频</span>，等待片刻，您的作品就完成了！
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          </section>

          {/* 进阶功能 */}
          <section className="grid md:grid-cols-2 gap-8 mb-20">
            <div className="glass-card p-8 rounded-2xl hover:border-purple-500/30 transition-colors">
              <h3 className="text-xl font-bold text-white mb-4 flex items-center">
                <span className="text-2xl mr-3">🎭</span>
                进阶：如何让角色长得一样？
              </h3>
              <p className="text-slate-400 mb-4 text-base">
                担心生成的角色一会变样？使用<strong>素材库</strong>功能：
              </p>
              <ul className="space-y-3 text-slate-400 text-sm">
                <li className="flex items-start">
                  <span className="text-purple-500 mr-2">•</span>
                  在首页进入"素材库"，创建角色分类（如"主角小明"）
                </li>
                <li className="flex items-start">
                  <span className="text-purple-500 mr-2">•</span>
                  生成并保存满意的角色图片
                </li>
                <li className="flex items-start">
                  <span className="text-purple-500 mr-2">•</span>
                  创建项目时选择该分类，AI 就会盯着这张脸画！
                </li>
              </ul>
            </div>

            <div className="glass-card p-8 rounded-2xl hover:border-pink-500/30 transition-colors">
              <h3 className="text-xl font-bold text-white mb-4 flex items-center">
                <span className="text-2xl mr-3">✍️</span>
                进阶：专业剧本创作
              </h3>
              <p className="text-slate-400 mb-4 text-base">
                想写长篇连续剧？试试<strong>剧本写作</strong>功能：
              </p>
              <ul className="space-y-3 text-slate-400 text-sm">
                <li className="flex items-start">
                  <span className="text-pink-500 mr-2">•</span>
                  在首页点击"编写剧本"，支持多章节管理
                </li>
                <li className="flex items-start">
                  <span className="text-pink-500 mr-2">•</span>
                  AI 润色功能帮助优化文笔
                </li>
                <li className="flex items-start">
                  <span className="text-pink-500 mr-2">•</span>
                  一键提取剧本中的角色，自动建立角色档案
                </li>
              </ul>
            </div>
          </section>

          <footer className="border-t border-slate-800 pt-8 text-center text-slate-500 text-sm">
            <p>© 2026 DaoYan Creation Platform. 让创作更简单。</p>
          </footer>
        </div>
      </main>
    </div>
  );
};

export default DocPage;
