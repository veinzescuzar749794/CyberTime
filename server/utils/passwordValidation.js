export function validPassword(password) {
  return (
    typeof password === 'string'
    && password.length >= 8
    && Buffer.byteLength(password, 'utf8') <= 72
  );
}
