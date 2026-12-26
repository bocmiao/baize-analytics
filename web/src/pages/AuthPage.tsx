import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, Sparkles, User } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/context/AppContext';

export function AuthPage({ mode }: { mode: 'login' | 'setup' }) {
  const { setupRequired, setupTokenRequired, refreshAuth, refreshSites } = useApp();
  const isSetup = mode === 'setup' || setupRequired;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [seedDemo, setSeedDemo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (isSetup) {
        await apiFetch('/api/auth/setup', {
          method: 'POST',
          body: {
            name,
            email,
            password,
            setupToken: setupTokenRequired ? setupToken : undefined,
            seedDemo,
          },
        });
      } else {
        await apiFetch('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
      }
      await refreshAuth();
      await refreshSites();
      window.location.href = '/app';
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bz-bg)] flex flex-col items-center justify-center p-5 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[360px] rounded-full blur-3xl opacity-30"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(11,105,255,0.4) 0%, rgba(6,182,212,0.2) 50%, transparent 72%)',
        }}
      />

      <div className="relative z-10 w-full max-w-[420px]">
        <a href="/" className="flex items-center justify-center gap-3 mb-7">
          <img
            src="/brand/baize-head-96.png"
            alt="白泽"
            className="w-11 h-11 rounded-2xl shadow-sm"
          />
          <div>
            <div className="text-xl font-bold tracking-tight text-[var(--bz-ink)]">白泽统计</div>
            <div className="text-[11px] font-semibold tracking-widest text-[var(--bz-accent)]">
              BAIZE ANALYTICS 2.0
            </div>
          </div>
        </a>

        <div className="bz-card p-7" style={{ boxShadow: 'var(--bz-shadow-pop)' }}>
          <div className="mb-6">
            <h1 className="text-xl font-bold tracking-tight text-[var(--bz-ink)]">
              {isSetup ? '初始化管理员账号' : '欢迎回到白泽'}
            </h1>
            <p className="text-[13px] text-[var(--bz-ink-2)] mt-1">
              {isSetup
                ? '创建首个站长账号，几秒内即可开始查看网站统计与 AI 洞察。'
                : '登录你的自托管统计工作台。'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl px-3.5 py-2.5 text-[13px] font-medium"
              style={{ background: 'var(--bz-rose-soft)', color: 'var(--bz-rose)' }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {isSetup && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--bz-ink-2)]">站长昵称</span>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--bz-ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例如：Miao"
                    className="bz-input pl-9"
                    autoComplete="name"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--bz-ink-2)]">登录账号 / 邮箱</span>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--bz-ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="输入账号或邮箱（如 testadmin）"
                  className="bz-input pl-9"
                  autoComplete="username"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--bz-ink-2)]">密码</span>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--bz-ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="password"
                  minLength={isSetup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSetup ? '至少 8 位密码' : '输入账号密码'}
                  className="bz-input pl-9"
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                />
              </div>
            </label>

            {isSetup && setupTokenRequired && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--bz-ink-2)]">初始化保护口令</span>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--bz-ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    type="password"
                    value={setupToken}
                    onChange={(e) => setSetupToken(e.target.value)}
                    placeholder="填写环境变量 SETUP_TOKEN"
                    className="bz-input pl-9"
                  />
                </div>
              </label>
            )}

            {isSetup && (
              <label
                className="flex items-start gap-2.5 rounded-xl p-3 border border-[var(--bz-border)] cursor-pointer"
                style={{ background: 'var(--bz-surface-hover)' }}
              >
                <input
                  type="checkbox"
                  checked={seedDemo}
                  onChange={(e) => setSeedDemo(e.target.checked)}
                  className="mt-0.5 accent-[var(--bz-accent)] w-4 h-4"
                />
                <div className="text-xs">
                  <div className="font-semibold text-[var(--bz-ink)] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--bz-accent)]" />
                    同时创建「白泽官方演示站」30 天体验数据
                  </div>
                  <div className="text-[var(--bz-ink-3)] mt-0.5">
                    立即可体验完整地图、漏斗、留存、性能、SEO 体检与 AI 洞察，随时可删除。
                  </div>
                </div>
              </label>
            )}

            <button type="submit" disabled={busy} className="bz-btn-primary w-full py-2.5 mt-2">
              <span>{busy ? '正在处理…' : isSetup ? '完成初始化并进入工作台' : '立即登录'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-[var(--bz-ink-3)] mt-5">
          <a href="/" className="hover:text-[var(--bz-ink)]">
            ← 返回白泽首页
          </a>
        </p>
      </div>
    </div>
  );
}
