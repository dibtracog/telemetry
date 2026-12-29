import { resolve } from 'node:path';

export default {
  output: 'export',
  devIndicators: false,
  experimental: { externalDir: true },
  webpack(config, { webpack }) {
    // Use the same pages and handlers with browser storage and local navigation.
    config.plugins.push(new webpack.NormalModuleReplacementPlugin(/(open\.ts|files\.ts|request\.ts|next\/navigation)$/, resource => {
      if (!/[\\/](app|db)([\\/]|$)/.test(resource.context) || resource.context.includes('node_modules')) return;
      const name = resource.request.split('/').pop();
      resource.request = resolve(import.meta.dirname, name === 'navigation' ? 'navigation.ts' : name);
    }));
    return config;
  },
};
