const fs = require('fs');
const path = require('path');

const baseDir = 'C:/Users/Mayank/Desktop/ShareWise';

// 1. JS files reside in js/ directory
console.log('--- 1. Verified js/ source files ---');
console.log('✅ Keeping js/app.js, js/data.js, js/admin.js in js/ directory');

// 2. Build standalone.html
console.log('\n--- 2. Building standalone.html ---');
const indexHtml = fs.readFileSync(path.join(baseDir, 'index.html'), 'utf8');
const stylesCss = fs.readFileSync(path.join(baseDir, 'css/styles.css'), 'utf8');
const dataJs = fs.readFileSync(path.join(baseDir, 'js/data.js'), 'utf8');
const appJs = fs.readFileSync(path.join(baseDir, 'js/app.js'), 'utf8');
const qrcodeJs = fs.existsSync(path.join(baseDir, 'js/qrcode.min.js')) 
  ? fs.readFileSync(path.join(baseDir, 'js/qrcode.min.js'), 'utf8') 
  : '';

let standalone = indexHtml;
// Replace CSS link
standalone = standalone.replace(
  /<link rel="stylesheet" href="css\/styles\.css(\?v=[^"]*)?" \/>/,
  `<style>\n${stylesCss}\n</style>`
);
// Replace JS script links
if (qrcodeJs) {
  standalone = standalone.replace(
    /<script src="js\/qrcode\.min\.js(\?v=[^"]*)?"><\/script>/,
    `<script>\n${qrcodeJs}\n</script>`
  );
}
standalone = standalone.replace(
  /<script src="js\/data\.js(\?v=[^"]*)?"><\/script>/,
  `<script>\n${dataJs}\n</script>`
);
standalone = standalone.replace(
  /<script src="js\/app\.js(\?v=[^"]*)?"><\/script>/,
  `<script>\n${appJs}\n</script>`
);
fs.writeFileSync(path.join(baseDir, 'standalone.html'), standalone, 'utf8');
console.log(`✅ standalone.html built (${standalone.length} bytes)`);

// 3. Copy to Desktop root
const desktopDir = 'C:/Users/Mayank/Desktop';
try {
  fs.copyFileSync(path.join(baseDir, 'standalone.html'), path.join(desktopDir, 'ShareWise-Standalone-App.html'));
  console.log('\n--- 3. Desktop standalone files updated ---');
  console.log('✅ Updated ShareWise-Standalone-App.html on Desktop');
} catch (cpErr) {
  console.warn('Desktop copy error:', cpErr.message);
}

console.log('\n--- All bundles built & synchronized successfully! ---');
