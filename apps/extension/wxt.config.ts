import { defineConfig } from 'wxt';
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  webExt: { disabled: true },
  manifest: {
    name: 'GapLens',
    description: 'Turn audience comments and public research into evidence-linked next steps.',
    minimum_chrome_version: '116',
    permissions: ['sidePanel'],
    host_permissions: ['https://*.youtube.com/*', 'https://youtu.be/*'],
    action: { default_title: 'Open GapLens' },
  },
});
