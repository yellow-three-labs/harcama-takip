import { biometricErrorMessage } from '../../lib/biometricErrors';

export type GateStatus = 'checking' | 'locked' | 'unlocked';

export type GateState = {
  status: GateStatus;
  /** Yalnızca Türkçe, kullanıcıya gösterilebilir mesaj tutulur. */
  error: string | null;
  attempting: boolean;
  retryable: boolean;
  active: boolean;
};

export type GateAction =
  | { type: 'READY'; skip: boolean }
  | { type: 'APP_STATE'; active: boolean }
  | { type: 'AUTH_START' }
  | { type: 'AUTH_SUCCESS' }
  | { type: 'AUTH_FAILURE'; code: string | null }
  | { type: 'AUTH_SETTLED' };

export function createGateState(active: boolean): GateState {
  return {
    status: 'checking',
    error: null,
    attempting: false,
    retryable: false,
    active,
  };
}

export function gateReducer(state: GateState, action: GateAction): GateState {
  switch (action.type) {
    case 'READY':
      return {
        ...state,
        status: action.skip ? 'unlocked' : 'locked',
        error: null,
        retryable: false,
      };
    case 'APP_STATE':
      return { ...state, active: action.active };
    case 'AUTH_START':
      if (!state.active || state.status !== 'locked' || state.attempting) return state;
      return { ...state, attempting: true, error: null, retryable: false };
    case 'AUTH_SUCCESS':
      return { ...state, status: 'unlocked', error: null, attempting: false, retryable: false };
    case 'AUTH_FAILURE':
      return {
        ...state,
        attempting: false,
        error: biometricErrorMessage(action.code),
        retryable: true,
      };
    case 'AUTH_SETTLED':
      return state.attempting ? { ...state, attempting: false } : state;
  }
}
