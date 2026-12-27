export interface PersonalPrize {
  id: string
  title: string
  image: string
  source: string
  earnedAt: string
  deliveredAt: string | null
  url: string
}

export interface AdminPrize extends Omit<PersonalPrize, 'url'> {
  kind: 'advent' | 'parcels' | 'crossword'
  winner: string
}
