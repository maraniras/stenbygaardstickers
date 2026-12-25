export interface CrosswordImage {
  row: number
  col: number
  width: number
  height: number
  src: string
  alt: string
  fit?: string
  position?: string
  hideCaption?: boolean
  arrowRow?: number
  arrowCol?: number
}
export type CrosswordPushStatus =
  'development' | 'not-configured' | 'unscheduled' | 'scheduled' | 'failed' | 'pending'
export interface CrosswordClue {
  clueRow?: number
  clueCol?: number
  icon?: string
  iconKind?: string
  clue: string
  length: number
  row: number
  col: number
  down: boolean
  image?: CrosswordImage
}
export interface CrosswordState {
  id?: import('../utils/crosswords').CrosswordId
  opensAt: string | null
  pushSchedule?: {
    opensAt: string
    status: 'scheduled' | 'failed'
    version?: number
    tokenKey?: string
  }
  pushSent?: Record<
    string,
    Partial<Record<'announced' | 'day-before' | 'reminder' | 'opened', string>>
  >
  winnerPushSentAt?: string
  winner: { name: string; at: string } | null
  /** The unique physical winner prize; entitlement follows winner, not later completions. */
  prizeDeliveredAt?: string
  finished: Record<string, { name: string; at: string; lifelineBadgeEligible?: true }>
  attempts: Record<string, number>
  steals?: Record<string, { id: string; cell: string; from: string; value: string; at: string }[]>
  progress?: Record<
    string,
    {
      letters: Record<string, string>
      startedAt?: string
      checkedDay?: string
      correctLetters?: Record<string, string>
      incorrectLetters?: Record<string, string>
      rejectedLetters?: Record<string, string[]>
    }
  >
}
export interface CrosswordView {
  lifelines?: import('../utils/crossword-lifelines').CrosswordLifelineView
  stealHelp?: import('../utils/crossword-steals').CrosswordStealHelp
  letterShop?: import('../utils/crossword-letters').CrosswordLetterShop
  id: import('../utils/crosswords').CrosswordId
  title: string
  winnerPrize: number
  completionPrize: number
  opensAt: string | null
  open: boolean
  preview: boolean
  winner: CrosswordState['winner']
  completed: boolean
  completedLetters?: Record<string, string>
  helpAt: string | null
  helpAvailable: boolean
  puzzle?: {
    revision: string
    columns: number
    rows: number
    entries: CrosswordClue[]
    decorations?: CrosswordImage[]
  }
}

/** Menu status only: no board, solutions, lifelines or wallet data. */
export type CrosswordMenuItem = Pick<
  CrosswordView,
  'id' | 'open' | 'opensAt' | 'winner' | 'completed'
>

export interface CrosswordAnswerKey {
  puzzle: NonNullable<CrosswordView['puzzle']>
  solution: Record<string, string>
}

export interface CrosswordAdminProgress {
  puzzle: NonNullable<CrosswordView['puzzle']>
  totalLetters: number
  players: {
    id: string
    label: string
    completed: boolean
    letters: Record<string, string>
    correctLetters: Record<string, string>
  }[]
}

export interface CrosswordHelp {
  /** Former guesses already revealed as wrong, grouped by cell. */
  rejectedLetters?: Record<string, string[]>
  /** Entered wrong values from the daily snapshot, never the correct answer. */
  incorrectLetters?: Record<string, string>
  available: boolean
  availableAt: string | null
  nextAt: string | null
  checkedDay: string | null
  correctLetters: Record<string, string>
}

export interface CrosswordLeaderboard {
  mode: 'filled' | 'correct'
  helpAt: string | null
  totalWords: number
  totalLetters: number
  players: {
    id: string
    name: string | null
    label: string
    words: number
    letters: number
    filledWords: number
    filledLetters: number
    completed: boolean
    winner: boolean
  }[]
}
