import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';

// 主进程、预加载、Vue 页面分三条线构建。页面可以引用 src/shared 里的文案和类型。
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
  },
  renderer: {
    resolve: {
      alias: {
        '@shared': resolve('src/shared'),
      },
    },
    plugins: [vue()],
    server: {
      fs: {
        allow: [resolve('src')],
      },
    },
  },
});
