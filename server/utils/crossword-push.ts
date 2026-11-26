// Compatibility entry for Nuxt auto-imports and existing API routes.
export {
  crosswordPushAuthorized,
  crosswordPushStatus,
  scheduleCrosswordPushes,
  checkCrosswordPushSchedule,
  deliverCrosswordPush,
  crosswordOpeningLabel,
  announceCrosswordOpening,
  announceCrosswordWinner,
  notifyCrosswordWinnerLater,
} from '../domains/crosswords/crossword-push'
