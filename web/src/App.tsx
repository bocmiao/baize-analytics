import React, { useState } from 'react';
import { AppProvider, useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/api';
import { AppShell } from '@/components/layout/AppShell';
import { Card, ChoiceCards, FormField, LoadingSkeleton, Modal, Select } from '@/components/ui/Primitives';
import { LandingPage } from '@/pages/LandingPage';
import { AuthPage } from '@/pages/AuthPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { RealtimePage } from '@/pages/RealtimePage';
import { TrafficPage } from '@/pages/TrafficPage';
import { AcquisitionPage } from '@/pages/AcquisitionPage';
import { ContentPage } from '@/pages/ContentPage';
import { AudiencePage } from '@/pages/AudiencePage';
import { BehaviorPage } from '@/pages/BehaviorPage';
import { SeoHealthPage } from '@/pages/SeoHealthPage';
import { AiCopilotPage } from '@/pages/AiCopilotPage';
import { SitesPage } from '@/pages/SitesPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { SharedDashboardPage } from '@/pages/SharedDashboardPage';

function WorkspaceApp() {
  const { authChecked, setupRequired, user, activeSite, sitesLoading, page, setActiveSiteId, setPage, refreshSites, notify } = useApp();
  const [addSiteOpen, setAddSiteOpen] = useState(false);
  const [siteForm, setSiteForm] = useState({
    name: '',
    domain: '',
    timezone: 'Asia/Shanghai',
    privacyMode: 'standard' as 'standard' | 'cookieless',
  });
  const [creatingSite, setCreatingSite] = useState(false);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bz-bg)]">
        <div className="w-64">
          <LoadingSkeleton rows={3} />
        </div>
      </div>
    );
  }

  if (setupRequired) {
    return <AuthPage mode="setup" />;
  }

  if (!user) {
    return <AuthPage mode="login" />;
  }

  async function handleCreateSite(e: React.FormEvent) {
    e.preventDefault();
    setCreatingSite(true);
    try {
      const res = await apiFetch<{ site: { id: string } }>('/api/sites', {
        method: 'POST',
        body: siteForm,
      });
      await refreshSites();
      setActiveSiteId(res.site.id);
      setPage('settings');
      setAddSiteOpen(false);
      setSiteForm({ name: '', domain: '', timezone: 'Asia/Shanghai', privacyMode: 'standard' });
      notify('站点已创建，请复制下方统计代码嵌入您的网站', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '创建站点失败', 'error');
    } finally {
      setCreatingSite(false);
    }
  }

  const renderPage = () => {
    if (page === 'sites') return <SitesPage onOpenAddSite={() => setAddSiteOpen(true)} />;
    if (sitesLoading && !activeSite) {
      return (
        <Card>
          <LoadingSkeleton rows={6} />
        </Card>
      );
    }
    if (!activeSite) return <SitesPage onOpenAddSite={() => setAddSiteOpen(true)} />;

    switch (page) {
      case 'overview':
        return <OverviewPage />;
      case 'realtime':
        return <RealtimePage />;
      case 'traffic':
        return <TrafficPage />;
      case 'acquisition':
        return <AcquisitionPage />;
      case 'content':
        return <ContentPage />;
      case 'audience':
        return <AudiencePage />;
      case 'behavior':
        return <BehaviorPage />;
      case 'seo':
        return <SeoHealthPage />;
      case 'ai':
        return <AiCopilotPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <OverviewPage />;
    }
  };

  return (
    <AppShell onOpenAddSite={() => setAddSiteOpen(true)}>
      {renderPage()}

      <Modal open={addSiteOpen} onClose={() => setAddSiteOpen(false)} title="添加新站点">
        <form onSubmit={handleCreateSite} className="space-y-4">
          <FormField label="站点名称">
            <input
              required
              value={siteForm.name}
              onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
              placeholder="例如：我的技术博客"
              className="bz-input"
            />
          </FormField>
          <FormField label="网站主域名">
            <input
              required
              value={siteForm.domain}
              onChange={(e) => setSiteForm({ ...siteForm, domain: e.target.value })}
              placeholder="blog.example.com"
              className="bz-input font-mono"
            />
          </FormField>
          <FormField label="统计时区">
            <Select
              value={siteForm.timezone}
              onChange={(v) => setSiteForm({ ...siteForm, timezone: v })}
              ariaLabel="统计时区"
              options={[
                { value: 'Asia/Shanghai', label: 'Asia/Shanghai (北京时间 UTC+8)' },
                { value: 'Asia/Hong_Kong', label: 'Asia/Hong_Kong (中国香港)' },
                { value: 'Asia/Tokyo', label: 'Asia/Tokyo (东京 UTC+9)' },
                { value: 'UTC', label: 'UTC (协调世界时)' },
                { value: 'America/Los_Angeles', label: 'America/Los_Angeles (美西)' },
              ]}
            />
          </FormField>
          <FormField label="隐私去重模式">
            <ChoiceCards
              value={siteForm.privacyMode}
              onChange={(v) => setSiteForm({ ...siteForm, privacyMode: v })}
              options={[
                {
                  value: 'standard',
                  title: '标准隐私模式',
                  badge: '推荐',
                  description: '第一方匿名随机标识，支持留存矩阵与转化漏斗',
                },
                {
                  value: 'cookieless',
                  title: '严格无 Cookie',
                  badge: '免弹窗',
                  description: '零客户端存储，仅当日动态哈希去重',
                },
              ]}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddSiteOpen(false)} className="bz-btn-ghost">
              取消
            </button>
            <button type="submit" disabled={creatingSite} className="bz-btn-primary">
              {creatingSite ? '正在创建…' : '创建站点'}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

function Router() {
  const path = window.location.pathname;
  if (path.startsWith('/share/')) {
    const token = path.slice('/share/'.length).split('/')[0];
    return <SharedDashboardPage token={token} />;
  }
  if (path === '/setup') return <AuthPage mode="setup" />;
  if (path === '/login') return <AuthPage mode="login" />;
  if (path.startsWith('/app')) return <WorkspaceApp />;
  return <LandingPage />;
}

export function App() {
  return (
    <AppProvider>
      <Router />
    </AppProvider>
  );
}
