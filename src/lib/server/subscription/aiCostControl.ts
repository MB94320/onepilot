import 'server-only';
/** LOT11 integration entrypoint. No provider is connected in LOT5. Never import from a client module. */
export { executeGuardedAi, executeGuardedAiResult } from './aiExecutionCore';
export type { AiRepository, BoundedAiProvider, BoundedAiResultProvider, AiRequest } from './aiExecutionCore';
