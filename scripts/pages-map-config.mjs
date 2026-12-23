// Only the public browser ID belongs in Pages. Never read a client secret.
export function publicMapId(value) {
  if (value === undefined || value === '') return '';
  if (!/^[a-zA-Z0-9_-]{4,20}$/.test(value)) {
    throw new Error('Check NAVER_MAP_CLIENT_ID. Use only the public browser Key ID.');
  }
  return value;
}

export function pagesMapConfig(id) {
  if (!publicMapId(id)) throw new Error('Set NAVER_MAP_CLIENT_ID in Actions repository variables.');
  return 'window.STAMPY_MAP_CONFIG = Object.freeze(' + JSON.stringify({naverKeyId:id}) + ');\n';
}
