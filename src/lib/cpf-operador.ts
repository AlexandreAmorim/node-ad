import { ActiveDirectoryService } from './active-directory';

/** Extrai 11 dígitos de CPF a partir de employeeID ou description do AD. */
export function digitosCpf(valor: unknown): string | undefined {
  if (valor == null) return undefined;
  const digitos = String(valor).replace(/\D/g, '');
  return digitos.length === 11 ? digitos : undefined;
}

/**
 * Resolve o CPF do operador autenticado.
 * Preferência: `document_user` do body → employeeID do AD → description do AD.
 */
export async function resolverCpfOperador(
  username: string,
  documentUser?: string,
): Promise<string> {
  const doBody = digitosCpf(documentUser);
  if (doBody) return doBody;

  const user = await ActiveDirectoryService.findUser(username);
  const cpf =
    digitosCpf(user?.employeeID) ||
    digitosCpf(user?.employeeId) ||
    digitosCpf(user?.description);

  if (!cpf) {
    throw new Error(
      'CPF do operador não cadastrado. Informe document_user ou cadastre o CPF no Active Directory.',
    );
  }

  return cpf;
}
