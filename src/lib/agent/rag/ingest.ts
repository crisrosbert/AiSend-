// src/lib/agent/rag/ingest.ts
//
// Reads a merchant's knowledge source (URL, text, FAQ, PDF text),
// splits it into chunks, and stores them in agent_kb_chunks.
//
// Called by:
//   - Brain page UI when merchant uploads a doc or pastes a URL
//   - POST /api/agent/ingest  (API route that calls this)

import { createClient } from '@supabase/supabase-js'
import { embedBatch, hasEmbeddingKey } from './embed'
import { safeFetch, readCapped } from '@/lib/security/safe-fetch'

// Untyped admin client (cast to any) — same pattern as runner.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null
function db() {
  if (!_client) {
    _client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )
  }
  return _client
}

export interface IngestSourceArgs {
  tenantId: string
  journeyId: string
  sourceId: string       // brain_sources.id row that triggered this
  sourceType: 'url' | 'text' | 'faq' | 'pdf'
  content?: string       // for type = text / faq (already extracted text)
  url?: string           // for type = url (we fetch it)
}

export interface IngestResult {
  chunksCreated: number
  sourceId: string
  status: 'success' | 'partial' | 'failed'
  error?: string
}

/**
 * Main entry point. Fetches/reads the source, chunks it, stores chunks.
 * Safe to call multiple times — deletes old chunks first (re-ingest on update).
 */
export async function ingestSource(
  args: IngestSourceArgs,
): Promise<IngestResult> {
  try {
    // 1. Get the raw text content
    //
    // Content supplied by the caller wins, even for sourceType 'url'.
    // The site crawler has already read the whole site and stripped its
    // navigation; re-fetching here would throw that away and index only
    // the homepage. Only fetch when nobody handed us text.
    let rawText: string | null = null

    if (args.content && args.content.trim()) {
      rawText = args.content
    } else if (args.sourceType === 'url' && args.url) {
      rawText = await fetchUrlText(args.url)
    }

    if (!rawText || rawText.trim().length < 10) {
      return {
        chunksCreated: 0,
        sourceId: args.sourceId,
        status: 'failed',
        error: 'No content extracted from source',
      }
    }

    // 2. Delete old chunks for this source (clean re-ingest)
    await db()
      .from('agent_kb_chunks')
      .delete()
      .eq('source_id', args.sourceId)

    // 3. Split into chunks
    const chunks = chunkText(rawText)
    if (chunks.length === 0) {
      return {
        chunksCreated: 0,
        sourceId: args.sourceId,
        status: 'failed',
        error: 'No chunks generated',
      }
    }

    // 4. Insert chunks in batches of 50
    //
    // The business comes from the journey these chunks belong to, read
    // once rather than per chunk. Knowledge is the thing that leaked
    // across agents before, so it is tagged at the row level and not
    // left to be inferred from a join at query time.
    const { data: journeyRow } = await db()
      .from('journeys')
      .select('business_id')
      .eq('id', args.journeyId)
      .maybeSingle()
    const businessId: string | null = journeyRow?.business_id ?? null

    const rows = chunks.map((content, i) => ({
      tenant_id: args.tenantId,
      business_id: businessId,
      journey_id: args.journeyId,
      source_id: args.sourceId,
      chunk_index: i,
      content,
      metadata: {
        source_type: args.sourceType,
        url: args.url ?? null,
        char_count: content.length,
      },
    }))

    const BATCH = 50

    // 4b. Embed each chunk, in the same batches as the insert below.
    //
    // Vector search is a pure upgrade over the full-text search that
    // already runs: a chunk with no embedding just keeps answering the
    // old way, so a missing OPENAI_API_KEY or a failed embeddings call
    // degrades this to what ingest already did before today, not to an
    // ingest failure. One request per batch rather than per chunk — a
    // 40-chunk site costs one or two calls, not forty.
    const embeddings: (number[] | null)[] = new Array(rows.length).fill(null)
    if (hasEmbeddingKey()) {
      for (let i = 0; i < rows.length; i += BATCH) {
        const slice = rows.slice(i, i + BATCH)
        try {
          const vectors = await embedBatch(slice.map((row) => row.content))
          vectors.forEach((vector, j) => {
            embeddings[i + j] = vector
          })
        } catch (err) {
          console.error('[rag/ingest] embedding batch failed, storing without vectors:', err)
        }
      }
    }

    let inserted = 0
    for (let i = 0; i < rows.length; i += BATCH) {
      const slice = rows.slice(i, i + BATCH).map((row, j) => ({
        ...row,
        embedding: embeddings[i + j],
      }))
      const { error } = await db()
        .from('agent_kb_chunks')
        .insert(slice)
      if (error) {
        console.error('[rag/ingest] batch insert error:', error.message)
      } else {
        inserted += Math.min(BATCH, rows.length - i)
      }
    }

    // 5. Mark the brain_sources row as ready
    await db()
      .from('brain_sources')
      .update({
        status: 'ready',
        chunk_count: inserted,
        updated_at: new Date().toISOString(),
      })
      .eq('id', args.sourceId)

    console.log(`[rag/ingest] ${inserted} chunks stored for source ${args.sourceId}`)

    return {
      chunksCreated: inserted,
      sourceId: args.sourceId,
      status: inserted > 0 ? 'success' : 'partial',
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[rag/ingest] error:', msg)

    await db()
      .from('brain_sources')
      .update({ status: 'error', updated_at: new Date().toISOString() })
      .eq('id', args.sourceId)

    return {
      chunksCreated: 0,
      sourceId: args.sourceId,
      status: 'failed',
      error: msg,
    }
  }
}

/**
 * Fetch a URL and extract its text content.
 * Phase 1: simple fetch + HTML strip (works for server-rendered pages).
 * Phase 2: use Puppeteer for JS-heavy SPAs.
 */
async function fetchUrlText(url: string): Promise<string | null> {
  try {
    // `url` is typed by the tenant: public addresses only (SSRF guard).
    const res = await safeFetch(url, {
      headers: {
        'User-Agent': 'PerfChat-Bot/1.0 (knowledge base indexer)',
        'Accept': 'text/html,text/plain',
      },
      timeoutMs: 10_000,
    })

    if (!res.ok) {
      console.warn(`[rag/ingest] URL fetch failed: ${res.status} for ${url}`)
      return null
    }

    const buf = await readCapped(res, 3 * 1024 * 1024)
    if (!buf) {
      console.warn('[rag/ingest] URL too large, skipped')
      return null
    }
    return extractTextFromHtml(new TextDecoder().decode(buf))
  } catch (err) {
    console.error('[rag/ingest] fetchUrlText error:', err)
    return null
  }
}

/**
 * Strip HTML tags and extract readable text.
 */
function extractTextFromHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Split text into overlapping chunks for storage.
 * Exported so it can be unit-tested independently.
 */
export function chunkText(
  text: string,
  maxWords = 350,
  overlapWords = 50,
): string[] {
  const paragraphs = text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 20)

  const chunks: string[] = []
  let current: string[] = []
  let currentWordCount = 0

  for (const para of paragraphs) {
    const words = para.split(/\s+/)

    if (currentWordCount + words.length > maxWords && current.length > 0) {
      chunks.push(current.join(' '))
      const overlap = current.slice(-overlapWords)
      current = [...overlap]
      currentWordCount = overlap.length
    }

    current.push(...words)
    currentWordCount += words.length
  }

  if (current.length > 0) {
    chunks.push(current.join(' '))
  }

  return chunks
}
