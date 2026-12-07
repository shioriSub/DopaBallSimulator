import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
  // 公開先のどのフォルダに置いても動くよう、相対パスで出力する
  base: './',
  server: { host: true },
});
