export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  id: number;
  name: string;
  email: string;
}

/** Payload decodificado do JWT (claims padrão emitidas pela API). */
export interface JwtPayload {
  sub: string; // email do usuário
  iss: string;
  exp: number;
  iat?: number;
}
