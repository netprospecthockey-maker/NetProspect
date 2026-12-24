// Bundles the 3D draft-night intro (three.js + scene) into one ES module
// served from the site's own origin: node build-intro.mjs
import {build} from 'esbuild';
await build({
  entryPoints:['intro/draft-night-scene.js'],
  outfile:'assets/intro/draft-night-3d.js',
  bundle:true,minify:true,format:'esm',target:'es2020',legalComments:'eof',logLevel:'info'
});
