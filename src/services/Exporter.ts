export class Exporter {
  public static async downloadAsHtml(content: string, filename = 'export.html') {
    const htmlTemplate = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>AI Engine Export</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    body { background: #0f172a; color: #f1f5f9; font-family: sans-serif; padding: 2rem; }
    .container { max-width: 800px; margin: 0 auto; }
    pre { background: #1e293b; padding: 1rem; border-radius: 0.5rem; overflow-x: auto; }
  </style>
</head>
<body>
  <div class="container">
    <h1 class="text-3xl font-bold mb-4">Engine Output</h1>
    <div class="prose prose-invert max-w-none">
      ${content}
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([htmlTemplate], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
}
