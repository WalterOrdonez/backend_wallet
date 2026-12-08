/** Configuración de Jest: pruebas unitarias en test/, cobertura mínima 80%. */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts', '!src/mcp/main.ts', '!src/**/index.ts'],
  coverageThreshold: {
    global: { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
};