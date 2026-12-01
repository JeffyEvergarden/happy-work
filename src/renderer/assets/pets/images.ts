// 目录里的图都登记在这里。scenes.json 里的 image 填相对 pets/ 的路径即可。

const loaded = import.meta.glob('./**/*.{png,jpg,jpeg,webp,gif}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

export function petImage(relativePath: string): string {
  const url = loaded[`./${relativePath}`];
  if (typeof url === 'string' && url) return url;
  const fallback = loaded['./normal/rest.webp'];
  return typeof fallback === 'string' ? fallback : '';
}
