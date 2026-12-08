import { readEnv } from '../../src/config/env';

describe('readEnv', () => {
  it('usa 3000 por defecto', () => {
    expect(readEnv({})).toEqual({ port: 3000 });
  });
  it('lee PORT', () => {
    expect(readEnv({ PORT: '8080' })).toEqual({ port: 8080 });
  });
  it.each(['abc', '-1', '0', '1.5'])('PORT inválido (%s) vuelve a 3000', (port) => {
    expect(readEnv({ PORT: port })).toEqual({ port: 3000 });
  });
});
