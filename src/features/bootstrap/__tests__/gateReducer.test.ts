import { createGateState, gateReducer, type GateState } from '../gateReducer';

function lockedState(active = true): GateState {
  return gateReducer(createGateState(active), { type: 'READY', skip: false });
}

describe('gateReducer', () => {
  it('kayıtlı biyometri yoksa kilidi atlar', () => {
    const state = gateReducer(createGateState(true), { type: 'READY', skip: true });
    expect(state.status).toBe('unlocked');
  });

  it('iptal edilen doğrulamada Türkçe hata mesajı gösterir ve tekrar denenebilir', () => {
    const started = gateReducer(lockedState(), { type: 'AUTH_START' });
    const failed = gateReducer(started, { type: 'AUTH_FAILURE', code: 'app_cancel' });

    expect(failed).toMatchObject({
      status: 'locked',
      error: 'Doğrulama yarıda kaldı, tekrar deneyin',
      retryable: true,
      attempting: false,
    });
    expect(failed.error).not.toContain('app_cancel');
  });

  it('yeniden deneme başarılı olunca kilidi açar ve hatayı temizler', () => {
    const failed = gateReducer(lockedState(), { type: 'AUTH_FAILURE', code: 'user_cancel' });
    const retried = gateReducer(failed, { type: 'AUTH_START' });
    const unlocked = gateReducer(retried, { type: 'AUTH_SUCCESS' });

    expect(retried).toMatchObject({ attempting: true, error: null, retryable: false });
    expect(unlocked).toMatchObject({
      status: 'unlocked',
      error: null,
      attempting: false,
      retryable: false,
    });
  });

  it('uygulama arka plandayken doğrulama başlatmaz', () => {
    const inactive = lockedState(false);
    expect(gateReducer(inactive, { type: 'AUTH_START' })).toBe(inactive);

    const active = gateReducer(inactive, { type: 'APP_STATE', active: true });
    expect(gateReducer(active, { type: 'AUTH_START' }).attempting).toBe(true);
  });

  it('devam eden istek varken ikinci başlatmayı yok sayar', () => {
    const started = gateReducer(lockedState(), { type: 'AUTH_START' });
    expect(gateReducer(started, { type: 'AUTH_START' })).toBe(started);
  });

  it('kilitli değilken doğrulama başlatmaz', () => {
    const unlocked = gateReducer(createGateState(true), { type: 'READY', skip: true });
    expect(gateReducer(unlocked, { type: 'AUTH_START' })).toBe(unlocked);
  });
});
