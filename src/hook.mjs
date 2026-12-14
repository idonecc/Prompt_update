let result = {};
try {
  const { response } = await import('./engine.mjs');
  const args = process.argv.slice(2);
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size <= 1024 * 1024) chunks.push(chunk);
  }
  if (size <= 1024 * 1024) {
    const event = JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''));
    result = response(event, {
      mode: args.find(a => a.startsWith('--mode='))?.slice(7),
      compact: args.includes('--compact'),
      portable: args.includes('--portable')
    });
  }
} catch {
  // Malformed events or an incomplete installation must not block the host.
}
process.stdout.write(JSON.stringify(result) + '\n');
