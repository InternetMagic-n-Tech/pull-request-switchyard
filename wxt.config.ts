import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  entrypointsDir: 'plugin-rendering',
  // Not a dot-folder: Chrome's "Load unpacked" picker hides hidden folders (.output).
  outDir: 'dist',
  modules: ['@wxt-dev/module-react'],
  // Keep source maps and readable code in every build so errors point at real source lines.
  vite: () => ({ build: { sourcemap: true, minify: false } }),
  manifest: ({ browser, command, manifestVersion }) => ({
    name: 'Switchyard',
    description: 'Capture PR review feedback as markdown and filter Files changed. Talks only to GitHub, and only after you allow it.',
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 96: 'icon/96.png', 128: 'icon/128.png' },
    permissions: ['storage', 'clipboardWrite'],
    host_permissions: ['https://github.com/*'],
    // Never granted at install: the popup's Access tab asks, per org, when the user clicks Allow.
    ...(manifestVersion === 3
      ? { optional_host_permissions: ['https://raw.githubusercontent.com/*', 'https://raw.github.com/*', 'https://*.github.com/*', 'https://patch-diff.githubusercontent.com/*'] }
      : { optional_permissions: ['https://raw.githubusercontent.com/*', 'https://raw.github.com/*', 'https://*.github.com/*', 'https://patch-diff.githubusercontent.com/*'] }),
    ...(manifestVersion === 3 && command === 'build'
      ? { content_security_policy: { extension_pages: "script-src 'self'; object-src 'self'; connect-src https://github.com https://raw.githubusercontent.com https://raw.github.com https://*.github.com https://patch-diff.githubusercontent.com" } }
      : {}),
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'switchyard@local',
              data_collection_permissions: { required: ['none'] },
            },
          } as never,
        }
      : {}),
  }),
});
