import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import type { ApiKeyEntryPublic, ApiRequestLog } from '../types';
import { api } from '../lib/api';

interface ApiSettingsViewProps {
  onPoolSummaryUpdated: (summary: {
    totalKeys: number;
    activeKeys: number;
    currentIndex: number;
    nextKeyName: string | null;
    hasEnvKey: boolean;
  }) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ApiSettingsView: React.FC<ApiSettingsViewProps> = ({
  onPoolSummaryUpdated,
  onNotify,
}) => {
  const [keys, setKeys] = useState<ApiKeyEntryPublic[]>([]);
  const [logs, setLogs] = useState<ApiRequestLog[]>([]);
  const [nextKeyName, setNextKeyName] = useState<string | null>(null);
  const [hasEnvKey, setHasEnvKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [customName, setCustomName] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'success' | 'failover' | 'error'>('all');

  const syncState = (res: {
    keys: ApiKeyEntryPublic[];
    currentIndex: number;
    nextKeyName: string | null;
    hasEnvKey: boolean;
    activeCount: number;
    logs: ApiRequestLog[];
  }) => {
    setKeys(res.keys);
    setLogs(res.logs);
    setNextKeyName(res.nextKeyName);
    setHasEnvKey(res.hasEnvKey);
    onPoolSummaryUpdated({
      totalKeys: res.keys.length,
      activeKeys: res.activeCount,
      currentIndex: res.currentIndex,
      nextKeyName: res.nextKeyName,
      hasEnvKey: res.hasEnvKey,
    });
  };

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await api.getApiSettings();
      syncState(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat pengaturan API.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !apiKeyInput.trim()) {
      onNotify('Nama kustom dan API Key wajib diisi.', 'error');
      return;
    }
    setAdding(true);
    try {
      const res = await api.addApiKey(customName.trim(), apiKeyInput.trim());
      syncState(res);
      setCustomName('');
      setApiKeyInput('');
      onNotify('API Key ditambahkan ke pool rotasi rolling.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menambah API Key.', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleToggleActive = async (entry: ApiKeyEntryPublic) => {
    if (entry.isEnvKey) return;
    try {
      const res = await api.updateApiKey(entry.id, { active: !entry.active });
      syncState(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui status key.', 'error');
    }
  };

  const handleRename = async (entry: ApiKeyEntryPublic, newName: string) => {
    if (entry.isEnvKey || !newName.trim()) return;
    try {
      const res = await api.updateApiKey(entry.id, { customName: newName.trim() });
      syncState(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengubah nama.', 'error');
    }
  };

  const handleDelete = async (entry: ApiKeyEntryPublic) => {
    if (entry.isEnvKey) return;
    try {
      const res = await api.deleteApiKey(entry.id);
      syncState(res);
      onNotify(`API Key "${entry.customName}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus API Key.', 'error');
    }
  };

  const handleTest = async (entry: ApiKeyEntryPublic) => {
    setTestingId(entry.id);
    try {
      const res = await api.testApiKey(entry.id);
      syncState(res);
      if (res.result.ok) {
        onNotify(`"${entry.customName}" aktif (${res.result.latencyMs}ms).`);
      } else {
        onNotify(`"${entry.customName}" gagal: ${res.result.message}`, 'error');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tes API gagal.', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const customKeys = keys.filter((k) => !k.isEnvKey);
    const target = idx + dir;
    if (target < 0 || target >= customKeys.length) return;
    const ordered = [...customKeys];
    const [item] = ordered.splice(idx, 1);
    ordered.splice(target, 0, item);
    try {
      const res = await api.reorderApiKeys(ordered.map((k) => k.id));
      syncState(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengubah urutan rotasi.', 'error');
    }
  };

  const handleResetCursor = async () => {
    const res = await api.resetRotationCursor();
    syncState(res);
    onNotify('Posisi rotasi dikembalikan ke API pertama.');
  };

  const handleClearLogs = async () => {
    const res = await api.clearApiLogs();
    syncState(res);
    onNotify('Riwayat request dibersihkan.');
  };

  const filteredLogs = logFilter === 'all' ? logs : logs.filter((l) => l.status === logFilter);
  const activeKeys = keys.filter((k) => k.active);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#6B7280] font-medium">
            Sistem Rolling Round-Robin · 1 Request = 1 API Key
          </p>
          <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
            Pengaturan API & Failover
          </h1>
          <p className="text-[13px] text-[#4B5563] mt-0.5 max-w-2xl">
            Setiap permintaan di seluruh aplikasi dan Remotion Studio memakai tepat satu API Key lalu otomatis berpindah ke API berikutnya secara berurutan, kembali ke awal saat mencapai akhir daftar.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetCursor}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Reset ke #1
          </button>
          <button
            type="button"
            onClick={loadSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Live Rotation Strip */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className="font-semibold text-[#111827]">
            Urutan Rotasi Aktif ({activeKeys.length} key)
          </span>
          <span className="text-[#4B5563]">
            Giliran request berikutnya:{' '}
            <span className="font-mono font-semibold text-[#D94826]">
              {nextKeyName ?? 'Tidak ada key aktif'}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] font-mono">
          {activeKeys.length === 0 ? (
            <span className="text-[#B45309]">Tambahkan minimal satu API Key untuk menjalankan fitur AI.</span>
          ) : (
            activeKeys.map((k, i) => (
              <React.Fragment key={k.id}>
                <span
                  className={`px-2.5 py-1 rounded-md border ${
                    k.isNext
                      ? 'border-[#D94826] bg-[#FEF2EE] text-[#B9381B] font-semibold'
                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]'
                  }`}
                >
                  #{i + 1} {k.customName}
                  {k.isNext ? ' (Berikutnya)' : ''}
                </span>
                {i < activeKeys.length - 1 ? <span className="text-[#9CA3AF]">→</span> : null}
              </React.Fragment>
            ))
          )}
          {activeKeys.length > 1 ? <span className="text-[#9CA3AF]">→ kembali ke #1</span> : null}
        </div>
      </div>

      {/* Add Key Form */}
      <form
        onSubmit={handleAddKey}
        className="bg-white border border-[#E5E7EB] rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
            Custom Nama API
          </label>
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Contoh: Studio Utama #1"
            className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px]"
          />
        </div>
        <div className="md:col-span-6">
          <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
            Gemini API Key
          </label>
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="Disimpan lokal di server (tidak pernah dikirim balik mentah ke browser)"
            className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px] font-mono"
            autoComplete="off"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={adding}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] disabled:opacity-60 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {adding ? 'Menambah...' : 'Tambah'}
          </button>
        </div>
      </form>

      {/* Keys Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
          <h2 className="font-display text-[17px] font-semibold text-[#111827]">
            Daftar API Key Rolling ({keys.length})
          </h2>
          {hasEnvKey ? (
            <span className="text-[12px] text-[#6B7280]">Environment key terdeteksi otomatis</span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#6B7280]">
                <th className="py-2.5 px-4 w-16">Urut</th>
                <th className="py-2.5 px-4 min-w-[180px]">Nama Kustom</th>
                <th className="py-2.5 px-4">Key (Masked)</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Request / Failover</th>
                <th className="py-2.5 px-4 text-right">Latensi</th>
                <th className="py-2.5 px-4 text-right min-w-[200px]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#6B7280]">
                    Memuat pool API...
                  </td>
                </tr>
              ) : keys.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#6B7280]">
                    Belum ada API Key. Tambahkan minimal satu API Key di formulir di atas.
                  </td>
                </tr>
              ) : (
                keys.map((entry, idx) => {
                  const statusLabel =
                    entry.lastStatus === 'healthy'
                      ? 'Sehat'
                      : entry.lastStatus === 'cooldown'
                      ? 'Kuota / Jeda'
                      : entry.lastStatus === 'error'
                      ? 'Error'
                      : 'Belum dites';
                  const statusColor =
                    entry.lastStatus === 'healthy'
                      ? 'text-[#15803D]'
                      : entry.lastStatus === 'cooldown'
                      ? 'text-[#B45309]'
                      : entry.lastStatus === 'error'
                      ? 'text-[#B91C1C]'
                      : 'text-[#6B7280]';
                  const customKeyCount = keys.filter((k) => !k.isEnvKey).length;

                  return (
                    <tr key={entry.id} className={entry.isNext ? 'bg-[#FEF2EE]/40' : 'hover:bg-[#FAFAFB]'}>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#111827]">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        {entry.isEnvKey ? (
                          <span className="font-medium text-[#111827]">{entry.customName}</span>
                        ) : (
                          <input
                            type="text"
                            defaultValue={entry.customName}
                            onBlur={(e) => {
                              if (e.target.value !== entry.customName) handleRename(entry, e.target.value);
                            }}
                            className="font-medium text-[#111827] bg-transparent border border-transparent hover:border-[#E5E7EB] focus:border-[#D94826] rounded px-1.5 py-0.5 w-full"
                          />
                        )}
                        {entry.isNext ? (
                          <span className="block text-[11px] font-medium text-[#D94826] mt-0.5">
                            Giliran berikutnya
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-[#4B5563]">
                        {entry.maskedKey}
                      </td>
                      <td className={`py-3 px-4 font-medium ${statusColor}`}>
                        {statusLabel}
                        {!entry.active ? ' (Nonaktif)' : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#374151]">
                        {entry.requestCount} / {entry.failoverCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#4B5563]">
                        {entry.lastLatencyMs ? `${entry.lastLatencyMs} ms` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTest(entry)}
                            disabled={testingId === entry.id}
                            className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-50"
                          >
                            <Zap className="w-3.5 h-3.5 text-[#D94826]" />
                            {testingId === entry.id ? 'Tes...' : 'Test API'}
                          </button>
                          {!entry.isEnvKey ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(entry)}
                                className="rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11.5px] font-medium text-[#374151]"
                              >
                                {entry.active ? 'Nonaktif' : 'Aktifkan'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMove(idx, -1)}
                                disabled={idx === 0}
                                className="p-1 rounded border border-[#E5E7EB] text-[#4B5563] disabled:opacity-30"
                                aria-label="Naikkan urutan"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMove(idx, 1)}
                                disabled={idx >= customKeyCount - 1}
                                className="p-1 rounded border border-[#E5E7EB] text-[#4B5563] disabled:opacity-30"
                                aria-label="Turunkan urutan"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(entry)}
                                className="p-1 text-[#6B7280] hover:text-[#B91C1C]"
                                aria-label="Hapus API Key"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request & Failover History */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[17px] font-semibold text-[#111827]">
            Riwayat Request & Failover ({logs.length})
          </h2>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg">
              {(['all', 'success', 'failover', 'error'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLogFilter(f)}
                  className={`px-2.5 py-1 rounded text-[11.5px] font-medium ${
                    logFilter === f ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                  }`}
                >
                  {f === 'all' ? 'Semua' : f === 'success' ? 'Sukses' : f === 'failover' ? 'Failover' : 'Error'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleClearLogs}
              className="text-[12px] text-[#6B7280] hover:text-[#B91C1C] font-medium px-2"
            >
              Bersihkan
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[12px] font-medium text-[#6B7280]">
              <tr>
                <th className="py-2.5 px-4">Waktu</th>
                <th className="py-2.5 px-4">Fitur</th>
                <th className="py-2.5 px-4">API Key Dipakai</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Latensi</th>
                <th className="py-2.5 px-4">Catatan Failover / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-[12.5px]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#6B7280]">
                    Belum ada riwayat request tercatat.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFAFB]">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#4B5563] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString('id-ID')}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#111827] whitespace-nowrap">
                      {log.feature}
                      <span className="block text-[11px] font-mono font-normal text-[#6B7280]">
                        {log.model}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#111827] whitespace-nowrap">
                      {log.apiKeyName}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-medium whitespace-nowrap ${
                        log.status === 'success'
                          ? 'text-[#15803D]'
                          : log.status === 'failover'
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]'
                      }`}
                    >
                      {log.status === 'success'
                        ? 'Sukses'
                        : log.status === 'failover'
                        ? `Failover (#${log.attemptNumber})`
                        : 'Error'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4B5563] whitespace-nowrap">
                      {log.latencyMs} ms
                    </td>
                    <td className="py-2.5 px-4 text-[#4B5563] max-w-[300px] truncate" title={log.errorMessage || log.failoverFrom}>
                      {log.failoverFrom
                        ? `Dialihkan dari: ${log.failoverFrom}`
                        : log.errorMessage || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
