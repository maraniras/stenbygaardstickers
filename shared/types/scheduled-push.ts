export interface ScheduledPush {
  shopOpensAt?: string
  bananasplitOpensAt?: string
  id: string
  title: string
  body: string
  url: string
  at: string
  recipients: string[] | null
  createdAt: string
  status: 'scheduled' | 'failed' | 'cancelled' | 'sent' | 'development'
  sentAt?: string
  error?: string
  delivered: string[]
  lease?: { token: string; until: number }
}
