export function cookieLooksLikeAuthSession(name: string) {
  return (
    name === "authjs.session-token" ||
    name === "__Secure-authjs.session-token" ||
    name.startsWith("authjs.session-token.") ||
    name.startsWith("__Secure-authjs.session-token.")
  );
}
