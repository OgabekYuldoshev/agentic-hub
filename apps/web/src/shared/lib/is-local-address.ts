const PRIVATE_HOST =
  /^(localhost|\[::1\]|127\.[\d.]+|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+|.+\.(local|internal))$/;

/** A guess for the form's switch: this computer or a private network. */
export function isLocalAddress(address: string): boolean {
  const url = URL.parse(address.trim());
  return url !== null && PRIVATE_HOST.test(url.hostname);
}
