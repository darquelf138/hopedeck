import commonjs from '@rollup/plugin-commonjs';
import nodeResolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';

const isWatching = !!process.env.ROLLUP_WATCH;
const sdPlugin = 'com.hopedeck.foundry.sdPlugin';

/** @type {import('rollup').RollupOptions} */
export default {
  input: 'src/plugin.js',
  output: { file: `${sdPlugin}/bin/plugin.js`, sourcemap: isWatching },
  plugins: [
    {
      name: 'watch-externals',
      buildStart() {
        this.addWatchFile(`${sdPlugin}/manifest.json`);
      }
    },
    nodeResolve({ browser: false, exportConditions: ['node'], preferBuiltins: true }),
    commonjs(),
    !isWatching && terser(),
    {
      name: 'emit-module-package-file',
      generateBundle() {
        this.emitFile({ fileName: 'package.json', source: '{ "type": "module" }', type: 'asset' });
      }
    }
  ]
};
