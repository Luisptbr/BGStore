/**
 * Erro base para regras de domínio da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
export class DomainError extends Error {
  public readonly code: string;
  public readonly httpStatus: number;

  constructor(message: string, code: string, httpStatus = 400) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.httpStatus = httpStatus;
  }
}
