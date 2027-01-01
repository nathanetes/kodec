// Makes Kodec.app and Kodec-mac.zip in mac/out from the website's files and the ones in this folder.
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname, root = path.join(here, '..');
const out = path.join(here, 'out'), stage = path.join(out, 'stage');
const pkg = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8'));

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
fs.copyFileSync(path.join(here, 'main.js'), path.join(stage, 'main.js'));
for (const f of ['index.html', 'src', 'media', 'docs/licenses']) fs.cpSync(path.join(root, f), path.join(stage, 'site', f), { recursive: true });
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, main: pkg.main }));

const [folder] = await packager({
  dir: stage, out, name: 'Kodec', platform: 'darwin', arch: 'arm64', overwrite: true, asar: true, prune: false,
  electronVersion: pkg.devDependencies.electron, appVersion: pkg.version, appBundleId: 'com.nathanetes.kodec',
  appCategoryType: 'public.app-category.photography', icon: path.join(here, 'icon.icns'), darwinDarkModeSupport: true,
});

const app = path.join(folder, 'Kodec.app');
// Kodec is in English only
for (const f of fs.readdirSync(path.join(app, 'Contents/Resources'))) {
  if (f.endsWith('.lproj') && f !== 'en.lproj') fs.rmSync(path.join(app, 'Contents/Resources', f), { recursive: true });
}

// A Mac with Apple silicon only opens signed apps. This is the plain local kind, with no Apple
// account behind it. Off a Mac, rcodesign (apple-codesign) does the same.
const run = (tool, ...args) => execFileSync(tool, args, { stdio: 'inherit' });
if (process.platform === 'darwin') run('codesign', '--force', '--deep', '--sign', '-', app);
else run('rcodesign', 'sign', app);

const zip = path.join(out, 'Kodec-mac.zip');
fs.rmSync(zip, { force: true });
if (process.platform === 'darwin') run('ditto', '-c', '-k', '--sequesterRsrc', '--keepParent', app, zip);
else execFileSync('zip', ['-qry9', zip, 'Kodec.app'], { cwd: folder, stdio: 'inherit' });
console.log('Made ' + zip);
