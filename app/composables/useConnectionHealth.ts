export interface ConnectionRead {
  at: number | null
  failed: boolean
}
export function useConnectionHealth() {
  const online = useState('connection-online', () => true)
  const reads = useState<Record<string, ConnectionRead>>('connection-reads', () => ({}))
  return { online, reads }
}
