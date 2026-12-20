import { NextResponse } from 'next/server'

// Dati di mercato per i grafici della home. Li scarichiamo dal server (così niente problemi
// di CORS) e li teniamo in cache 10 minuti, per non martellare le fonti gratuite.
// sempre eseguita a richiesta (niente dati vuoti congelati in fase di build); i dati scaricati restano in cache 10 minuti
export const dynamic = 'force-dynamic'

type Series = { id: string; name: string; symbol: string; unit: 'usd' | 'pts'; price: number; change: number; points: number[] }

const CRYPTO = [
  { id: 'btc', name: 'Bitcoin', symbol: 'BTC', pair: 'BTCUSDT' },
  { id: 'eth', name: 'Ethereum', symbol: 'ETH', pair: 'ETHUSDT' },
  { id: 'sol', name: 'Solana', symbol: 'SOL', pair: 'SOLUSDT' },
]
const STOCKS = [
  { id: 'spx', name: 'S&P 500', symbol: '^GSPC' },
  { id: 'ndx', name: 'Nasdaq', symbol: '^IXIC' },
  { id: 'dax', name: 'DAX', symbol: '^GDAXI' },
]

async function getJson(url: string, headers?: Record<string, string>) {
  const res = await fetch(url, { headers, next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

function build(base: { id: string; name: string; symbol: string }, unit: Series['unit'], points: number[]): Series {
  const clean = points.filter((n) => Number.isFinite(n) && n > 0)
  if (clean.length < 5) throw new Error('dati insufficienti')
  const first = clean[0]
  const last = clean[clean.length - 1]
  return { ...base, unit, price: last, change: ((last - first) / first) * 100, points: clean }
}

async function crypto(c: (typeof CRYPTO)[number]) {
  // API pubblica dei dati di mercato di Binance (candele giornaliere, senza chiave)
  const rows = (await getJson(`https://data-api.binance.vision/api/v3/klines?symbol=${c.pair}&interval=1d&limit=30`)) as unknown[][]
  return build(c, 'usd', rows.map((r) => Number(r[4])))
}

async function stock(s: (typeof STOCKS)[number]) {
  // endpoint "chart" di Yahoo Finance (non ufficiale, senza chiave)
  const json = await getJson(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s.symbol)}?range=1mo&interval=1d`,
    { 'User-Agent': 'Mozilla/5.0 (compatible; AIRobotApp/1.0)' },
  )
  const closes = json?.chart?.result?.[0]?.indicators?.quote?.[0]?.close as (number | null)[] | undefined
  if (!closes) throw new Error('risposta non valida')
  return build(s, 'pts', closes.filter((n): n is number => typeof n === 'number'))
}

const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? [r.value] : [])

export async function GET() {
  const [c, s] = await Promise.all([Promise.allSettled(CRYPTO.map(crypto)), Promise.allSettled(STOCKS.map(stock))])
  return NextResponse.json(
    { crypto: c.flatMap(ok), stocks: s.flatMap(ok) },
    { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } },
  )
}
