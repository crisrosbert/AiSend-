'use client'

/**
 * File: src/app/(dashboard)/ai-agent/settings/page.tsx
 * Purpose: AI Agent configuration — brand voice, language, enable/disable, product sync
 */

import { useEffect, useState, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { PageHead } from '@/components/ui/page-head'
import { ShopTabsV3 } from '@/v3/ai-agent/shop-tabs'
import '@/v3/shared/shared-v3.css'
import '@/v3/ai-agent/ai-agent.css'
import { Save, RefreshCw, AlertCircle, CheckCircle2, Loader2, Timer } from 'lucide-react'

// Stable singleton supabase client (avoids recreating on every render)
const supabase = createClient()

// ─── Types ────────────────────────────────────────────────────────────────────

interface AgentConfig {
  id: string
  store_name: string
  store_url: string | null
  brand_voice_prompt: string
  language: string
  is_enabled: boolean
  scrape_status: string
  embed_status: string
  last_synced_at: string | null
}

const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Hinglish', 'Tamil', 'Telugu', 'Marathi', 'Bengali', 'Gujarati']

function statusLabel(scrape: string, embed: string): { text: string; color: string } {
  if (scrape === 'running') return { text: 'Scraping products…', color: 'text-blue-600' }
  if (scrape === 'failed')  return { text: 'Scrape failed', color: 'text-red-600' }
  if (embed === 'running')  return { text: 'Embedding products…', color: 'text-blue-600' }
  if (embed === 'failed')   return { text: 'Embed failed', color: 'text-red-600' }
  if (scrape === 'done' && embed === 'done') return { text: 'Catalog ready ✓', color: 'text-green-600' }
  return { text: 'Not synced', color: 'text-gray-500' }
}

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AiAgentSettingsPage() {
  const [config, setConfig]     = useState<AgentConfig | null>(null)
  const [loading, setLoading]   = useState(true)
  const [saving, setSaving]     = useState(false)
  const [syncing, setSyncing]   = useState(false)
  const [saveMsg, setSaveMsg]   = useState<string | null>(null)
  const [error, setError]       = useState<string | null>(null)
  const [elapsed, setElapsed]   = useState(0)
  const syncStartRef            = useRef<number | null>(null)

  // Form state
  const [storeName, setStoreName]   = useState('')
  const [storeUrl, setStoreUrl]     = useState('')
  const [brandVoice, setBrandVoice] = useState('')
  const [language, setLanguage]     = useState('English')
  const [isEnabled, setIsEnabled]   = useState(false)

  // ── Get auth user id (always matches RLS auth.uid()) ─────────────────────────
  async function getAuthUserId(): Promise<string | null> {
    const { data: { user } } = await supabase.auth.getUser()
    return user?.id ?? null
  }

  // ── Load config ───────────────────────────────────────────────────────────────
  const loadConfig = useCallback(async () => {
    const userId = await getAuthUserId()
    if (!userId) { setLoading(false); return }

    const { data, error } = await supabase
      .from('ai_agent_configs')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (error && error.code !== 'PGRST116') {
      setError('Failed to load config')
      setLoading(false)
      return
    }

    if (data) {
      setConfig(data)
      setStoreName(data.store_name ?? '')
      setStoreUrl(data.store_url ?? '')
      setBrandVoice(data.brand_voice_prompt ?? '')
      setLanguage(data.language ?? 'English')
      setIsEnabled(data.is_enabled ?? false)
    }
    setLoading(false)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void loadConfig() }, [loadConfig])

  // ── Poll sync status ONLY on page load when DB shows a stale 'running' state ──
  // (i.e. a previous sync was interrupted — we don't poll during an active sync
  //  because the embed loop manages state directly via setConfig)
  useEffect(() => {
    if (!config?.id) return
    if (syncing) return // active sync: let the embed loop manage state, don't poll
    const isStaleRunning = config.scrape_status === 'running' || config.embed_status === 'running'
    if (!isStaleRunning) return

    // Stale running state on load — poll until it resolves or we reset it to failed
    let attempts = 0
    const interval = setInterval(async () => {
      attempts++
      const { data } = await supabase
        .from('ai_agent_configs')
        .select('scrape_status, embed_status, last_synced_at')
        .eq('id', config.id)
        .single()

      if (data) {
        setConfig((prev) => prev ? { ...prev, ...data } : prev)
        if (data.scrape_status !== 'running' && data.embed_status !== 'running') {
          clearInterval(interval)
        }
      }
      // After 10 polls (40s) with no change, mark as failed so UI unblocks
      if (attempts >= 10) {
        clearInterval(interval)
        setConfig((prev) => prev
          ? { ...prev, scrape_status: prev.scrape_status === 'running' ? 'failed' : prev.scrape_status, embed_status: prev.embed_status === 'running' ? 'failed' : prev.embed_status }
          : prev
        )
      }
    }, 4000)

    return () => clearInterval(interval)
  }, [config?.id, syncing]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Stopwatch: driven by isSyncRunning, not by startTimer/stopTimer ──────────
  const isSyncRunning = syncing || config?.scrape_status === 'running' || config?.embed_status === 'running'

  useEffect(() => {
    if (!isSyncRunning) {
      syncStartRef.current = null
      return
    }
    if (!syncStartRef.current) syncStartRef.current = Date.now()
    setElapsed(0)
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - (syncStartRef.current ?? Date.now())) / 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [isSyncRunning])

  // ── Save settings ─────────────────────────────────────────────────────────────
  async function handleSave() {
    setSaving(true)
    setError(null)
    setSaveMsg(null)

    const userId = await getAuthUserId()
    if (!userId) { setError('Not logged in.'); setSaving(false); return }

    const payload = {
      user_id:            userId,
      store_name:         storeName.trim() || 'My Store',
      store_url:          storeUrl.trim() || null,
      brand_voice_prompt: brandVoice.trim() || 'Be helpful, friendly and professional.',
      language,
      is_enabled:         isEnabled,
      updated_at:         new Date().toISOString(),
    }

    const { data, error } = await supabase
      .from('ai_agent_configs')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single()

    if (error) {
      setError('Save failed: ' + error.message)
    } else {
      setConfig(data)
      setSaveMsg('Settings saved!')
      setTimeout(() => setSaveMsg(null), 3000)
    }
    setSaving(false)
  }

  // ── Trigger product sync ──────────────────────────────────────────────────────
  async function handleSync() {
    if (!storeUrl.trim()) { setError('Add your store URL before syncing.'); return }

    setSyncing(true)
    setError(null)

    const userId = await getAuthUserId()
    if (!userId) { setError('Not logged in.'); setSyncing(false); return }

    // Upsert config first so the row definitely exists
    await supabase.from('ai_agent_configs').upsert({
      user_id:            userId,
      store_name:         storeName.trim() || 'My Store',
      store_url:          storeUrl.trim(),
      brand_voice_prompt: brandVoice.trim() || 'Be helpful, friendly and professional.',
      language,
      is_enabled:         isEnabled,
      scrape_status:      'running',
      embed_status:       'pending',
      updated_at:         new Date().toISOString(),
    }, { onConflict: 'user_id' })

    setConfig((prev) => prev ? { ...prev, scrape_status: 'running', embed_status: 'pending' } : prev)

    // STEP 1: Scrape products (fast, <5s)
    const res = await fetch('/api/ai-agent/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeUrl: storeUrl.trim() }),
    })

    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError('Sync failed: ' + (body.error ?? res.statusText))
      setSyncing(false)
      return
    }

    // STEP 2: Embed in small batches — keep calling /api/ai-agent/embed until done
    // Each call embeds 10 products and returns { done, embedded, remaining }
    setConfig((prev) => prev ? { ...prev, scrape_status: 'done', embed_status: 'running' } : prev)

    let attempts = 0
    const MAX_ATTEMPTS = 200  // 200 × 10 products = 2000 products max
    let lastRemaining = Infinity  // Track progress to detect stuck loops

    while (attempts < MAX_ATTEMPTS) {
      attempts++
      try {
        const embRes = await fetch('/api/ai-agent/embed', { method: 'POST' })
        if (!embRes.ok) {
          const body = await embRes.json().catch(() => ({}))
          setError('Embedding failed: ' + (body.error ?? embRes.statusText))
          setSyncing(false)
          return
        }
        const embBody = await embRes.json() as { done: boolean; embedded: number; remaining: number }

        // ── Done! All products embedded ──
        if (embBody.done) {
          setConfig((prev) => prev ? { ...prev, embed_status: 'done', last_synced_at: new Date().toISOString() } : prev)
          setSyncing(false)
          return
        }

        // ── Stuck detection: if remaining isn't decreasing, embeddings aren't saving ──
        if (embBody.remaining >= lastRemaining) {
          // Give it 3 tries before giving up (network hiccups happen)
          if (attempts > 3 && embBody.remaining >= lastRemaining) {
            console.error('[Embed loop] Stuck — remaining not decreasing:', embBody.remaining)
            setError(`Embedding stuck at ${embBody.remaining} products remaining. Check Vercel logs.`)
            setSyncing(false)
            return
          }
        }
        lastRemaining = embBody.remaining

        // Small delay between batches
        await new Promise((r) => setTimeout(r, 300))
      } catch (err) {
        console.error('[Embed loop] error:', err)
        setError('Embedding failed — check console')
        setSyncing(false)
        return
      }
    }

    setError('Embedding timed out. Try syncing again to continue.')
    setSyncing(false)
  }

  // ── Render ────────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    )
  }

  const syncSt = config
    ? statusLabel(config.scrape_status, config.embed_status)
    : { text: 'Not synced', color: 'text-gray-500' }
  const syncTone = syncSt.color.includes('green') ? 'ok' : syncSt.color.includes('red') ? 'bad' : syncSt.color.includes('blue') ? 'info' : 'draft'

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Settings"
        subtitle="Configure how the agent talks to your customers"
        actions={
          <button onClick={handleSave} disabled={saving || isSyncRunning} className="ai3-save">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        }
      />
      <ShopTabsV3 active="settings" />

      {error && <div className="ai3-msg bad" role="alert"><AlertCircle size={16} /> {error}</div>}
      {saveMsg && <div className="ai3-msg ok" role="status"><CheckCircle2 size={16} /> {saveMsg}</div>}

      <section className="v3-card ai3-sw" style={{ marginBottom: 16 }}>
        <div>
          <b>AI Agent is {isEnabled ? 'on' : 'off'}</b>
          <small>{isEnabled ? 'Agent is replying to customers on WhatsApp' : 'Agent is paused — messages go to manual inbox'}</small>
        </div>
        <button type="button" role="switch" aria-checked={isEnabled} aria-label="Toggle agent"
          onClick={() => setIsEnabled((v) => !v)} className="ai3-switch"><i /></button>
      </section>

      <div className="ai3-two">
        <section className="v3-card">
          <div className="v3-hd"><h2>Store info</h2></div>
          <div className="ai3-pad ai3-form">
            <label>
              <span>Store name</span>
              <input value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="My Store" />
            </label>
            <label>
              <span>Store URL</span>
              <input value={storeUrl} onChange={(e) => setStoreUrl(e.target.value)} placeholder="https://yourstore.myshopify.com" />
              <small>Shopify, WooCommerce or any product catalog URL</small>
            </label>
          </div>
        </section>

        <section className="v3-card">
          <div className="v3-hd"><h2>Agent personality</h2></div>
          <div className="ai3-pad ai3-form">
            <label>
              <span>Brand voice</span>
              <textarea value={brandVoice} onChange={(e) => setBrandVoice(e.target.value)} rows={3}
                placeholder="Be friendly, helpful and professional. Always offer alternatives if a product is out of stock." />
            </label>
            <label>
              <span>Reply language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGE_OPTIONS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
          </div>
        </section>
      </div>

      <section className="v3-card" style={{ marginTop: 16 }}>
        <div className="v3-hd">
          <h2>Product catalog</h2>
          <span className={`v3-chip ${syncTone}`}>{syncSt.text}</span>
        </div>
        <div className="ai3-pad ai3-sync">
          <div>
            <p>Sync pulls products from your store URL and builds the AI search index so the agent can answer product questions.</p>
            {config?.last_synced_at && <small>Last synced: {new Date(config.last_synced_at).toLocaleString()}</small>}
            {isSyncRunning && (
              <div className="ai3-timer">
                <Timer size={16} className="animate-pulse" />
                <b>{formatElapsed(elapsed)}</b>
                <span>{config?.scrape_status === 'running' ? 'fetching products from store…' : 'building AI search index…'}</span>
              </div>
            )}
          </div>
          <button onClick={handleSync} disabled={isSyncRunning || !storeUrl.trim()} className="ai3-save">
            <RefreshCw size={15} className={isSyncRunning ? 'animate-spin' : ''} />
            {isSyncRunning ? 'Syncing…' : 'Sync products'}
          </button>
        </div>
      </section>
    </div>
  )
}
