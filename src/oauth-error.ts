export function oauthErrorMessage(code: string) {
  if (code === "access_denied") return "A entrada pelo Google foi cancelada. Você pode tentar novamente.";
  if (code === "unable_to_create_user" || code === "signup_disabled")
    return "Não foi possível criar sua conta agora. Tente novamente ou fale com a administração.";
  if (code === "account_not_linked")
    return "Use o mesmo e-mail confirmado na sua conta do Google ou tente novamente.";
  return "Não foi possível concluir a entrada pelo Google. Tente novamente ou fale com a administração.";
}
