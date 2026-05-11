const fs = require('fs');
['src/ui/webviews/dashboard.ts', 'src/ui/webviews/prompt-helper.ts', 'src/extension.ts'].forEach(f => {
  if (fs.existsSync(f)) {
    let content = fs.readFileSync(f, 'utf8');
    content = content.replace(/\\`/g, '`');
    fs.writeFileSync(f, content);
    console.log('Fixed', f);
  }
});
