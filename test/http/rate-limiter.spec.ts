import { Response } from 'express';
import { DomainError } from '../../src/domain/errors';
import { createRateLimiter } from '../../src/http/rate-limiter';

function setup(options = {}) {
  let now = new Date('2026-12-05T10:00:00Z').getTime();
  const limiter = createRateLimiter({ ...options, clock: () => new Date(now) });
  const hit = (uid: string) => {
    const next = jest.fn();
    limiter({} as never, { locals: { uid } } as unknown as Response, next);
    return next.mock.calls[0]?.[0] as DomainError | undefined;
  };
  return { hit, advance: (ms: number) => { now += ms; } };
}

describe('createRateLimiter (SPEC-004 R14)', () => {
  it('permite 20 solicitudes por minuto y rechaza la 21', () => {
    const { hit } = setup();
    for (let i = 0; i < 20; i++) expect(hit('u1')).toBeUndefined();
    expect(hit('u1')).toEqual(new DomainError('RATE_LIMITED'));
  });

  it('cada usuario tiene su propia ventana', () => {
    const { hit } = setup({ limit: 1 });
    expect(hit('u1')).toBeUndefined();
    expect(hit('u1')).toBeDefined();
    expect(hit('u2')).toBeUndefined();
  });

  it('la ventana se desliza: tras un minuto vuelve a permitir', () => {
    const { hit, advance } = setup({ limit: 1 });
    hit('u1');
    advance(59_999);
    expect(hit('u1')).toBeDefined();
    advance(1);
    expect(hit('u1')).toBeUndefined();
  });

  it('una solicitud rechazada no cuenta para la ventana', () => {
    const { hit, advance } = setup({ limit: 1 });
    hit('u1');
    advance(30_000);
    hit('u1');
    advance(30_000);
    expect(hit('u1')).toBeUndefined();
  });

  it('descarta usuarios inactivos cuando hay muchos', () => {
    const { hit, advance } = setup({ limit: 1 });
    for (let i = 0; i < 1001; i++) hit(`u${i}`);
    advance(60_000);
    expect(hit('u1')).toBeUndefined();
    expect(hit('u1001')).toBeUndefined();
  });

  it('usa el reloj y los límites por defecto', () => {
    const limiter = createRateLimiter();
    const next = jest.fn();
    limiter({} as never, { locals: { uid: 'x' } } as unknown as Response, next);
    expect(next).toHaveBeenCalledWith();
  });
});
