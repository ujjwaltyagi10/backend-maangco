// Mocks image imports so TypeScript data files can run in Node.js
export async function resolve(specifier, context, nextResolve) {
  if (/\.(png|jpg|jpeg|svg|gif|webp)$/.test(specifier)) {
    return { shortCircuit: true, url: `data:text/javascript,export default "${specifier}"` };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("data:text/javascript,")) {
    const src = decodeURIComponent(url.slice("data:text/javascript,".length));
    return { shortCircuit: true, format: "module", source: src };
  }
  return nextLoad(url, context);
}
