/* eslint-disable @typescript-eslint/no-require-imports, no-undef */
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// pnpm keeps some packages, including @babel/runtime, inside the Expo
// virtual store rather than the hoisted node_modules folders.
const expoPackageDir = path.dirname(
  fs.realpathSync(require.resolve('expo/package.json', { paths: [projectRoot] })),
);
const expoStoreModules = path.dirname(expoPackageDir);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
  expoStoreModules,
];

// Workspace packages import TypeScript with a .js suffix. Metro only
// follows that suffix when the compiled file exists.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  try {
    const resolved = context.resolveRequest(context, moduleName, platform);
    // The CommonJS build of libphonenumber-js/max omits the Metadata export
    // that the type definitions and the ESM build both provide. Hermes then
    // crashes on `new Metadata()`.
    if (
      moduleName === 'libphonenumber-js/max' &&
      resolved.type === 'sourceFile' &&
      resolved.filePath.endsWith(`${path.sep}index.cjs`)
    ) {
      return {
        type: 'sourceFile',
        filePath: resolved.filePath.replace(/index\.cjs$/, 'index.js'),
      };
    }
    return resolved;
  } catch (error) {
    if (moduleName.startsWith('.') && moduleName.endsWith('.js')) {
      const stem = moduleName.slice(0, -3);
      for (const extension of ['.ts', '.tsx']) {
        try {
          return context.resolveRequest(context, stem + extension, platform);
        } catch {
          // Try the next TypeScript extension.
        }
      }
    }
    throw error;
  }
};

module.exports = config;
