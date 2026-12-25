import React from 'react';
import {
  Building2,
  Compass,
  Film,
  FolderOpen,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Menu,
  X,
} from 'lucide-react';
import type { AppView, BrandProfile } from '../types';
import { PWAInstallButton } from './PWAControls';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  brands: BrandProfile[];
  activeBrandId: string;
  onSelectBrand: (id: string) => void;
  apiNextKeyName: string | null;
  activeApiCount: number;
  renderQueueCount: number;
  mobileOpen: boolean;
  onToggleMobile: (open: boolean) => void;
}

const STAGE_ITEMS: Array<{ id: AppView; step: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'brands', step: '01', label: 'Brand Profiles', icon: Building2 },
  { id: 'research', step: '02', label: 'Riset & Ide', icon: Compass },
  { id: 'storyboard', step: '03', label: 'Storyboard', icon: Layers },
  { id: 'flow', step: '04', label: 'Flow & Editor', icon: LayoutTemplate },
  { id: 'remotion', step: '05', label: 'Remotion Studio', icon: Film },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  brands,
  activeBrandId,
  onSelectBrand,
  apiNextKeyName,
  activeApiCount,
  renderQueueCount,
  mobileOpen,
  onToggleMobile,
}) => {
  const handleNav = (view: AppView) => {
    onSelectView(view);
    onToggleMobile(false);
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E5E7EB]">
      {/* Brand Wordmark */}
      <div className="flex items-center justify-between px-5 h-[60px] border-b border-[#E5E7EB] shrink-0">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="font-display text-[19px] font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
        >
          CiptaGram
        </button>
        <button
          type="button"
          onClick={() => onToggleMobile(false)}
          className="lg:hidden p-1.5 text-[#4B5563] hover:text-[#111827]"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Brand Switcher */}
      <div className="px-4 py-4 border-b border-[#E5E7EB]">
        <label
          htmlFor="brand-switcher"
          className="block text-[11px] font-medium text-[#6B7280] mb-1.5"
        >
          Channel Brand Aktif
        </label>
        <select
          id="brand-switcher"
          value={activeBrandId}
          onChange={(e) => onSelectBrand(e.target.value)}
          className="w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-[13px] font-medium text-[#111827] transition-colors hover:border-[#D1D5DB]"
        >
          {brands.length === 0 ? (
            <option value="">Belum ada brand</option>
          ) : (
            brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.brandName}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Main 5-Stage Pipeline */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Navigasi utama">
        <div>
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg text-[13px] transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'dashboard'
                ? 'bg-[#FEF2EE] text-[#B9381B] font-semibold'
                : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
            }`}
          >
            <LayoutDashboard
              className={`w-4 h-4 shrink-0 ${activeView === 'dashboard' ? 'text-[#D94826]' : 'text-[#6B7280]'}`}
            />
            <span>Dashboard & Analisa</span>
          </button>
        </div>

        <div className="pt-4 border-t border-[#E5E7EB]">
          <p className="px-2.5 text-[11px] font-medium text-[#6B7280] mb-2">
            Alur Produksi Konten
          </p>
          <ul className="space-y-1">
            {STAGE_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-[13px] transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#FEF2EE] text-[#B9381B] font-semibold'
                        : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D94826]' : 'text-[#6B7280]'}`} />
                      <span className="truncate">
                        {item.step}. {item.label}
                      </span>
                    </span>
                    {item.id === 'remotion' && renderQueueCount > 0 ? (
                      <span className="font-mono text-[11px] tabular-nums text-[#6B7280]">
                        {renderQueueCount}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="pt-4 border-t border-[#E5E7EB]">
          <p className="px-2.5 text-[11px] font-medium text-[#6B7280] mb-2">
            Sistem & Penyimpanan
          </p>
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => handleNav('assets')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg text-[13px] transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'assets'
                    ? 'bg-[#FEF2EE] text-[#B9381B] font-semibold'
                    : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <FolderOpen
                  className={`w-4 h-4 shrink-0 ${activeView === 'assets' ? 'text-[#D94826]' : 'text-[#6B7280]'}`}
                />
                <span>Aset Lokal</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => handleNav('api-settings')}
                className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-[13px] transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'api-settings'
                    ? 'bg-[#FEF2EE] text-[#B9381B] font-semibold'
                    : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <KeyRound
                    className={`w-4 h-4 shrink-0 ${activeView === 'api-settings' ? 'text-[#D94826]' : 'text-[#6B7280]'}`}
                  />
                  <span>Pengaturan API</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#6B7280]">
                  {activeApiCount}
                </span>
              </button>
            </li>
          </ul>
        </div>
      </nav>

      {/* Quiet local storage, install & next rolling key hint */}
      <div className="px-4 py-3.5 border-t border-[#E5E7EB] text-[12px] text-[#6B7280] space-y-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span>Penyimpanan</span>
            <span className="font-medium text-[#374151]">Lokal · Offline</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="shrink-0">Rotasi berikut</span>
            <span className="font-mono text-[11px] text-[#111827] truncate">
              {apiNextKeyName ?? 'Belum ada'}
            </span>
          </div>
        </div>
        <PWAInstallButton />
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#111827]/40"
            onClick={() => onToggleMobile(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[270px] max-w-[85vw] h-full shadow-xl">
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
};

export const MobileMenuButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="lg:hidden p-2 -ml-2 rounded-lg text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]"
    aria-label="Buka menu navigasi"
  >
    <Menu className="w-5 h-5" />
  </button>
);
